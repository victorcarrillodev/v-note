import { appError, err, ok, systemClock, type AppError, type Result } from "@vnote/shared";
import {
  parseDiagramDefaults,
  restoreDiagramDefaults,
  savePageDefaultStyle,
  SearchIndex,
  sha256Hex,
  type AssetStore,
  type DiagramDefaults,
  type PageStyle,
  type SqlStore,
} from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import { mergeWorkspaceWords } from "@vnote/modules/spellcheck";
import { insertAssetNotes, validateAssetNotes, type AssetNoteRow } from "../domain/assetNotes";
import { insertStickies, validateStickies, type StickiesBackup } from "../domain/stickies";
import { insertDatabases, validateDatabases, type DbFile, type RemindersFile } from "../domain/databases";
import { FORMAT_VERSION } from "../domain/serialize";
import { insertTags, validateTags, type TagsFile } from "../domain/tags";
import type { UnifiedWorkspaceMeta } from "./appBackupService";
import { DATA_FILE_RE, type ParsedPage, dec, invalid, parseJsonObject, parsePageEntry, styleFrom, upsertDatabaseInTx, upsertPageInTx, wordsFrom } from "./remotePageRows";

// Aplicación incremental de los archivos de un espacio y alta del espacio si no existe (spec 013, T-008: movido sin cambios desde applyRemoteSync.ts).
export const WS_FILE_RE = /^workspaces\/([^/]+)\/(.+)$/;
export const WS_DATA_FILE_RE = /^workspaces\/([^/]+)\/data\/([^/]+)\.json$/;
export const WS_META_FILE_RE = /^workspaces\/([^/]+)\/workspace\.json$/;

export async function applyIncrementalWorkspaceFiles(
  relFiles: Map<string, Uint8Array>,
  target: { store: SqlStore; assets: AssetStore },
  /** Diccionario del espacio cuando se calculó la fusión; sin él, lo que llega se une a lo que hay. */
  wordsBase?: readonly string[],
): Promise<Result<{ appliedPages: number }, AppError>> {
  let formatVersion = FORMAT_VERSION;
  const wsBytes = relFiles.get("workspace.json");
  if (wsBytes) {
    const ws = parseJsonObject(wsBytes, "workspace.json");
    if (!ws.ok) return ws;
    if (typeof ws.value.formatVersion === "number") {
      if (ws.value.formatVersion > FORMAT_VERSION) {
        return err(
          appError("UNSUPPORTED_VERSION", "Este respaldo es de una versión más nueva de la aplicación", {
            found: ws.value.formatVersion,
            supported: FORMAT_VERSION,
          }),
        );
      }
      formatVersion = ws.value.formatVersion;
    }
  }

  const pages: ParsedPage[] = [];
  for (const [path, bytes] of relFiles) {
    if (!DATA_FILE_RE.test(path)) continue;
    const parsed = parsePageEntry(path, bytes, formatVersion);
    if (!parsed.ok) return parsed;
    pages.push(parsed.value);
  }

  const assets: [string, Uint8Array][] = [];
  for (const [path, bytes] of relFiles) {
    if (!path.startsWith("assets/")) continue;
    const hash = path.slice("assets/".length);
    if ((await sha256Hex(bytes)) !== hash) {
      return invalid(`El adjunto ${hash} está dañado (su contenido no coincide con su huella)`);
    }
    assets.push([hash, bytes]);
  }

  const existingPageRows = await target.store.query<{ id: string }>("SELECT id FROM pages");
  const allPageIds = new Set<string>([
    ...existingPageRows.map((r) => r.id),
    ...pages.map((p) => p.id),
  ]);

  const parsedDbs: { path: string; data: unknown }[] = [];
  for (const [path, bytes] of [...relFiles].filter(([p]) => p.startsWith("databases/")).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const d = parseJsonObject(bytes, path);
    if (!d.ok) return d;
    parsedDbs.push({ path, data: d.value });
  }

  let remindersRaw: unknown;
  const hasReminders = relFiles.has("reminders.json");
  if (hasReminders) {
    const r = parseJsonObject(relFiles.get("reminders.json")!, "reminders.json");
    if (!r.ok) return r;
    remindersRaw = r.value;
  }

  let validatedDbs: DbFile[] = [];
  let validatedReminders: RemindersFile | null = null;
  if (parsedDbs.length > 0 || hasReminders) {
    const dbsRes = validateDatabases(parsedDbs, remindersRaw, allPageIds);
    if (!dbsRes.ok) return dbsRes;
    validatedDbs = dbsRes.value.databases;
    validatedReminders = dbsRes.value.reminders;
  }

  let validatedTags: TagsFile | null = null;
  const hasTags = relFiles.has("tags.json");
  if (hasTags) {
    const t = parseJsonObject(relFiles.get("tags.json")!, "tags.json");
    if (!t.ok) return t;
    const tagsRes = validateTags(t.value, allPageIds);
    if (!tagsRes.ok) return tagsRes;
    validatedTags = tagsRes.value;
  }

  let validatedNotes: AssetNoteRow[] = [];
  const hasAssetNotes = relFiles.has("asset-notes.json");
  if (hasAssetNotes) {
    const n = parseJsonObject(relFiles.get("asset-notes.json")!, "asset-notes.json");
    if (!n.ok) return n;
    const notesRes = validateAssetNotes(n.value);
    if (!notesRes.ok) return notesRes;
    validatedNotes = notesRes.value;
  }

  let validatedStickies: StickiesBackup = { boards: [], groups: [], notes: [] };
  const hasStickies = relFiles.has("stickies.json");
  if (hasStickies) {
    const s = parseJsonObject(relFiles.get("stickies.json")!, "stickies.json");
    if (!s.ok) return s;
    const stickiesRes = validateStickies(s.value);
    if (!stickiesRes.ok) return stickiesRes;
    validatedStickies = stickiesRes.value;
  }

  let diagramDefaults: DiagramDefaults | null = null;
  if (relFiles.has("diagram-defaults.json")) {
    const r = parseJsonObject(relFiles.get("diagram-defaults.json")!, "diagram-defaults.json");
    if (!r.ok) return r;
    const dd = parseDiagramDefaults(r.value);
    if (!dd.ok) return dd;
    diagramDefaults = dd.value;
  }

  let pageDefaultStyle: PageStyle | null = null;
  if (relFiles.has("page-defaults.json")) {
    try {
      pageDefaultStyle = styleFrom(JSON.parse(dec.decode(relFiles.get("page-defaults.json")!)));
    } catch {
      // Campo de estilo dañado: se ignora de forma segura
    }
  }

  const words = wordsFrom(relFiles);

  for (const [, bytes] of assets) {
    await target.assets.put(bytes);
  }

  const index = new SearchIndex(target.store, systemClock);
  await target.store.transaction(async (tx) => {
    await tx.exec("PRAGMA defer_foreign_keys = ON");
    for (const p of pages) {
      await upsertPageInTx(tx, index, p);
    }
    for (const d of validatedDbs) {
      await upsertDatabaseInTx(tx, d);
    }
    if (validatedReminders) {
      await tx.exec("DELETE FROM tasks");
      await tx.exec("DELETE FROM reminder_state");
      await insertDatabases(tx, [], validatedReminders);
    }
    if (hasTags) {
      await tx.exec("DELETE FROM page_tags");
      await tx.exec("DELETE FROM tags");
      await insertTags(tx, validatedTags);
    }
    if (hasAssetNotes) {
      await tx.exec("DELETE FROM asset_notes");
      await insertAssetNotes(tx, validatedNotes);
    }
    if (hasStickies) {
      await tx.exec("DELETE FROM sticky_notes");
      await tx.exec("DELETE FROM sticky_groups");
      await tx.exec("DELETE FROM sticky_boards");
      await insertStickies(tx, validatedStickies);
    }
    if (diagramDefaults !== null) {
      await restoreDiagramDefaults(tx, diagramDefaults);
    }
    if (pageDefaultStyle !== null) {
      await savePageDefaultStyle(tx, pageDefaultStyle);
    }
    if (words) await mergeWorkspaceWords(tx, words, wordsBase);
  });

  return ok({ appliedPages: pages.length });
}

export function readWorkspaceNameFromFiles(wsFiles: Map<string, Uint8Array>, fallbackId: string): string {
  const raw = wsFiles.get("workspace.json");
  if (!raw) return fallbackId;
  try {
    const parsed = JSON.parse(dec.decode(raw)) as { name?: unknown };
    if (typeof parsed.name === "string" && parsed.name.trim().length > 0) return parsed.name.trim();
  } catch {
    // Se usa fallbackId
  }
  return fallbackId;
}

export async function ensureWorkspace(
  mgr: WorkspaceManager,
  meta: UnifiedWorkspaceMeta,
  appliedWorkspaces: string[],
): Promise<Result<void>> {
  const listRes = await mgr.list();
  if (!listRes.ok) return listRes;
  const existing = listRes.value.find((w) => w.id === meta.id);

  if (!existing) {
    const created = await mgr.create({ name: meta.name, id: meta.id });
    if (!created.ok) return created;
    if (meta.color !== undefined) {
      const colored = await mgr.setColor(meta.id, meta.color);
      if (!colored.ok) return colored;
    }
    if (meta.isCaptureDefault) {
      const def = await mgr.setCaptureDefault(meta.id);
      if (!def.ok) return def;
    }
    appliedWorkspaces.push(meta.id);
    return ok(undefined);
  }

  let changed = false;
  if (existing.name !== meta.name) {
    const renamed = await mgr.rename(meta.id, meta.name);
    if (!renamed.ok) return renamed;
    changed = true;
  }
  if (existing.color !== meta.color) {
    const colored = await mgr.setColor(meta.id, meta.color);
    if (!colored.ok) return colored;
    changed = true;
  }
  if (meta.isCaptureDefault && !existing.isCaptureDefault) {
    const def = await mgr.setCaptureDefault(meta.id);
    if (!def.ok) return def;
    changed = true;
  }
  if (changed) appliedWorkspaces.push(meta.id);
  return ok(undefined);
}
