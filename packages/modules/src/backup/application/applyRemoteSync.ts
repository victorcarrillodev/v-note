import * as Y from "yjs";
import { appError, err, ok, systemClock, type AppError, type Result } from "@vnote/shared";
import {
  blocksToPlainText,
  cleanDescription,
  indexPageLinksIn,
  parseCover,
  parseCoverCredit,
  parseDiagramDefaults,
  parseStyle,
  restoreDiagramDefaults,
  savePageDefaultStyle,
  SearchIndex,
  sha256Hex,
  styleToText,
  toYjs,
  type AssetStore,
  type Block,
  type CoverCredit,
  type DiagramDefaults,
  type PageStyle,
  type SqlExecutor,
  type SqlStore,
} from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import { parseWordList } from "@vnote/modules/spellcheck";
import { DICTIONARY_PATH } from "../domain/syncMerge";
import { insertAssetNotes, validateAssetNotes, type AssetNoteRow } from "../domain/assetNotes";
import { insertDatabases, validateDatabases, type DbFile, type RemindersFile } from "../domain/databases";
import { parsePortablePreferences, toFlatPortablePreferences, type PortablePreferenceKey } from "../domain/portablePrefs";
import { FORMAT_VERSION } from "../domain/serialize";
import type { MergePlan } from "../domain/syncMerge";
import { insertTags, validateTags, type TagsFile } from "../domain/tags";
import type { UnifiedAppMetadata, UnifiedWorkspaceMeta } from "./appBackupService";
import { restoreFromFiles } from "./restore";

export type ActiveEditorGuard = {
  isPageActivelyEdited(workspaceId: string, pageId: string): boolean;
  hasUnsavedEdits?(workspaceId: string, pageId: string): boolean;
};

export type ApplyRemoteSyncDeps = {
  workspaces: WorkspaceManager;
  assetsFor: (location: string) => AssetStore;
  activeWorkspaceId?: string | null;
  editorGuard?: ActiveEditorGuard;
  onPreferencesApplied?: (prefs: Partial<Record<PortablePreferenceKey, unknown>>) => void | Promise<void>;
  /** Recibe la lista completa del diccionario personal que llegó del destino (ya fusionada). */
  onPersonalDictionaryApplied?: (words: string[]) => void | Promise<void>;
};

export type DeferredRemotePage = {
  workspaceId: string;
  pageId: string;
  path: string;
  bytes: Uint8Array;
  hasUnsavedEdits: boolean;
};

export type ApplyRemoteSyncResult = {
  appliedWorkspaces: string[];
  appliedPages: number;
  deletedPages: number;
  deletedWorkspaces: string[];
  activeWorkspaceDeleted: boolean;
  deferredPages: DeferredRemotePage[];
  preferencesApplied: boolean;
};

const dec = new TextDecoder();
const KINDS = new Set(["note", "board", "database"]);
const WS_FILE_RE = /^workspaces\/([^/]+)\/(.+)$/;
const DATA_FILE_RE = /^data\/([^/]+)\.json$/;
const WS_DATA_FILE_RE = /^workspaces\/([^/]+)\/data\/([^/]+)\.json$/;
const WS_META_FILE_RE = /^workspaces\/([^/]+)\/workspace\.json$/;

const invalid = (message: string, details?: Record<string, unknown>) =>
  err(appError("INVALID", message, details));

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const styleFrom = (v: unknown): PageStyle => (isRecord(v) ? parseStyle(JSON.stringify(v)) : {});

type ParsedPage = {
  id: string;
  parentId: string | null;
  position: string;
  title: string;
  icon: string | null;
  cover: string | null;
  kind: string;
  favorite: boolean;
  style: PageStyle;
  description: string | null;
  locked: boolean;
  coverCredit: CoverCredit | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  deletedRootId: string | null;
  blocks: Block[];
};

function parseJsonObject(bytes: Uint8Array, what: string): Result<Record<string, any>> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const parsed = JSON.parse(dec.decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? ok(parsed)
      : invalid(`${what} no es un objeto válido`);
  } catch {
    return invalid(`${what} está dañado`);
  }
}

function parsePageEntry(path: string, bytes: Uint8Array, formatVersion: number): Result<ParsedPage> {
  const parsed = parseJsonObject(bytes, path);
  if (!parsed.ok) return parsed;
  const p = parsed.value;
  if (typeof p.id !== "string" || path !== `data/${p.id}.json`) {
    return invalid(`La ruta ${path} no coincide con el id de la página`);
  }
  if (typeof p.title !== "string" || typeof p.position !== "string" || !KINDS.has(p.kind)) {
    return invalid(`La página ${p.id} tiene campos inválidos`);
  }
  if (!Array.isArray(p.blocks)) return invalid(`La página ${p.id} no tiene una lista de bloques`);
  if (typeof p.createdAt !== "number" || typeof p.updatedAt !== "number") {
    return invalid(`La página ${p.id} no tiene fechas válidas`);
  }
  const style = styleFrom(p.style);
  if (formatVersion < 2 && p.fullWidth === true) style.spacing = { ...style.spacing, width: "full" };
  const cover = typeof p.cover === "string" && parseCover(p.cover) !== null ? p.cover : null;
  return ok({
    id: p.id,
    parentId: p.parentId ?? null,
    position: p.position,
    title: p.title,
    icon: p.icon ?? null,
    cover,
    kind: p.kind,
    favorite: p.favorite === true,
    style,
    description: typeof p.description === "string" ? cleanDescription(p.description) : null,
    locked: p.locked === true,
    coverCredit: cover?.startsWith("asset:") ? parseCoverCredit(p.coverCredit) : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    deletedAt: p.deletedAt ?? null,
    deletedRootId: p.deletedRootId ?? null,
    blocks: p.blocks as Block[],
  });
}

async function upsertPageInTx(
  tx: SqlExecutor,
  index: SearchIndex,
  p: ParsedPage,
): Promise<void> {
  await tx.exec(
    `INSERT INTO pages(id, parent_id, position, title, icon, cover, kind, favorite, style, description, locked, cover_credit, created_at, updated_at, deleted_at, deleted_root_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       parent_id=excluded.parent_id,
       position=excluded.position,
       title=excluded.title,
       icon=excluded.icon,
       cover=excluded.cover,
       kind=excluded.kind,
       favorite=excluded.favorite,
       style=excluded.style,
       description=excluded.description,
       locked=excluded.locked,
       cover_credit=excluded.cover_credit,
       created_at=excluded.created_at,
       updated_at=excluded.updated_at,
       deleted_at=excluded.deleted_at,
       deleted_root_id=excluded.deleted_root_id`,
    [
      p.id,
      p.parentId,
      p.position,
      p.title,
      p.icon,
      p.cover,
      p.kind,
      p.favorite ? 1 : 0,
      styleToText(p.style),
      p.description,
      p.locked ? 1 : 0,
      p.coverCredit ? JSON.stringify(p.coverCredit) : null,
      p.createdAt,
      p.updatedAt,
      p.deletedAt,
      p.deletedRootId,
    ],
  );
  await tx.exec("DELETE FROM page_docs WHERE page_id = ?", [p.id]);
  if (p.blocks.length > 0) {
    const doc = new Y.Doc();
    toYjs(p.blocks, doc.getXmlFragment("doc"));
    await tx.exec(
      "INSERT INTO page_docs(page_id, seq, kind, data, created_at) VALUES (?, 0, 'snapshot', ?, ?)",
      [p.id, Y.encodeStateAsUpdate(doc), p.updatedAt],
    );
  }
  await index.upsertIn(tx, p.id, p.title, blocksToPlainText(p.blocks));
  await indexPageLinksIn(tx, p.id, p.blocks);
}

async function upsertDatabaseInTx(tx: SqlExecutor, d: DbFile): Promise<void> {
  await tx.exec(
    `INSERT INTO databases(id, name, page_id, host_page_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name=excluded.name,
       page_id=excluded.page_id,
       host_page_id=excluded.host_page_id,
       created_at=excluded.created_at,
       updated_at=excluded.updated_at`,
    [d.id, d.name, d.pageId ?? null, d.hostPageId ?? null, d.createdAt, d.updatedAt],
  );
  await tx.exec("DELETE FROM views WHERE database_id = ?", [d.id]);
  await tx.exec("DELETE FROM cell_values WHERE database_id = ?", [d.id]);
  await tx.exec("DELETE FROM db_rows WHERE database_id = ?", [d.id]);
  await tx.exec("DELETE FROM properties WHERE database_id = ?", [d.id]);

  for (const p of d.properties) {
    await tx.exec(
      "INSERT INTO properties(id, database_id, name, type, position, config) VALUES (?, ?, ?, ?, ?, ?)",
      [p.id, d.id, p.name, p.type, p.position, JSON.stringify(p.config)],
    );
  }
  for (const v of d.views) {
    await tx.exec(
      "INSERT INTO views(id, database_id, name, type, position, config) VALUES (?, ?, ?, ?, ?, ?)",
      [v.id, d.id, v.name, v.type, v.position, JSON.stringify(v.config)],
    );
  }
  for (const r of d.rows) {
    await tx.exec(
      "INSERT INTO db_rows(database_id, page_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [d.id, r.pageId, r.position, r.createdAt, r.updatedAt],
    );
    for (const [propId, value] of Object.entries(r.values)) {
      await tx.exec(
        "INSERT INTO cell_values(database_id, page_id, property_id, value) VALUES (?, ?, ?, ?)",
        [d.id, r.pageId, propId, JSON.stringify(value)],
      );
    }
  }
  for (const l of d.links) {
    await tx.exec(
      "INSERT OR IGNORE INTO relation_links(property_id, from_page_id, to_page_id) VALUES (?, ?, ?)",
      [l.propertyId, l.from, l.to],
    );
  }
}

async function applyIncrementalWorkspaceFiles(
  relFiles: Map<string, Uint8Array>,
  target: { store: SqlStore; assets: AssetStore },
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
    if (diagramDefaults !== null) {
      await restoreDiagramDefaults(tx, diagramDefaults);
    }
    if (pageDefaultStyle !== null) {
      await savePageDefaultStyle(tx, pageDefaultStyle);
    }
  });

  return ok({ appliedPages: pages.length });
}

function readWorkspaceNameFromFiles(wsFiles: Map<string, Uint8Array>, fallbackId: string): string {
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

async function ensureWorkspace(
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

/**
 * Aplica de forma atómica los cambios remotos de un `MergePlan` sobre SQLite, `WorkspaceManager`
 * y preferencias portables, respetando el guardia de edición activa.
 */
export async function applyRemoteSync(
  deps: ApplyRemoteSyncDeps,
  plan: MergePlan,
): Promise<Result<ApplyRemoteSyncResult>> {
  const appliedWorkspaces: string[] = [];
  const deletedWorkspaces: string[] = [];
  const deferredPages: DeferredRemotePage[] = [];
  let appliedPages = 0;
  let deletedPages = 0;
  let activeWorkspaceDeleted = false;
  let preferencesApplied = false;

  // 1. Espacios eliminados por lápida (T-044)
  const deletedWsIds = new Set<string>();
  for (const path of plan.toDeleteLocally) {
    const m = WS_META_FILE_RE.exec(path);
    if (m) deletedWsIds.add(m[1]!);
  }

  let incomingWorkspacesMeta: UnifiedWorkspaceMeta[] | null = null;
  const appWsBytes = plan.toApplyLocally.get("app/workspaces.json");
  if (appWsBytes) {
    let parsed: UnifiedAppMetadata;
    try {
      parsed = JSON.parse(dec.decode(appWsBytes)) as UnifiedAppMetadata;
    } catch {
      return invalid("app/workspaces.json está dañado");
    }
    if (!parsed || !Array.isArray(parsed.workspaces)) {
      return invalid("app/workspaces.json no es válido");
    }
    incomingWorkspacesMeta = parsed.workspaces;
  }

  const currentListRes = await deps.workspaces.list();
  if (!currentListRes.ok) return currentListRes;
  const currentById = new Map(currentListRes.value.map((w) => [w.id, w]));

  if (incomingWorkspacesMeta) {
    const incomingIds = new Set(incomingWorkspacesMeta.map((w) => w.id));
    for (const wsId of currentById.keys()) {
      if (!incomingIds.has(wsId) && plan.toDeleteLocally.some((p) => p.startsWith(`workspaces/${wsId}/`))) {
        deletedWsIds.add(wsId);
      }
    }
  }

  for (const wsId of [...deletedWsIds].sort()) {
    const existing = currentById.get(wsId);
    if (!existing) continue;
    const delRes = await deps.workspaces.delete(wsId, { typedName: existing.name });
    if (!delRes.ok) return delRes;
    deletedWorkspaces.push(wsId);
    if (deps.activeWorkspaceId === wsId) activeWorkspaceDeleted = true;
  }

  // 2. Crear o actualizar espacios (T-042)
  if (incomingWorkspacesMeta) {
    for (const meta of incomingWorkspacesMeta) {
      if (deletedWsIds.has(meta.id)) continue;
      const res = await ensureWorkspace(deps.workspaces, meta, appliedWorkspaces);
      if (!res.ok) return res;
    }
  }

  // 3. Agrupar archivos entrantes por espacio y filtrar páginas en edición activa (T-043, T-045)
  const filesByWorkspace = new Map<string, Map<string, Uint8Array>>();
  for (const [path, bytes] of plan.toApplyLocally) {
    const m = WS_FILE_RE.exec(path);
    if (!m) continue;
    const wsId = m[1]!;
    const relPath = m[2]!;
    if (deletedWsIds.has(wsId)) continue;

    const pageMatch = DATA_FILE_RE.exec(relPath);
    if (pageMatch && deps.editorGuard?.isPageActivelyEdited(wsId, pageMatch[1]!)) {
      deferredPages.push({
        workspaceId: wsId,
        pageId: pageMatch[1]!,
        path,
        bytes,
        hasUnsavedEdits: deps.editorGuard.hasUnsavedEdits?.(wsId, pageMatch[1]!) ?? false,
      });
      continue;
    }

    let wsMap = filesByWorkspace.get(wsId);
    if (!wsMap) {
      wsMap = new Map<string, Uint8Array>();
      filesByWorkspace.set(wsId, wsMap);
    }
    wsMap.set(relPath, bytes);
  }

  // Aplicar archivos por espacio
  for (const [wsId, relFiles] of [...filesByWorkspace.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const listNow = await deps.workspaces.list();
    if (!listNow.ok) return listNow;
    if (!listNow.value.some((w) => w.id === wsId)) {
      const ensured = await ensureWorkspace(
        deps.workspaces,
        {
          id: wsId,
          name: readWorkspaceNameFromFiles(relFiles, wsId),
          isCaptureDefault: listNow.value.length === 0,
        },
        appliedWorkspaces,
      );
      if (!ensured.ok) return ensured;
    }

    const opened = await deps.workspaces.open(wsId);
    if (!opened.ok) return opened;
    const assets = deps.assetsFor(opened.value.workspace.location);

    const existingCount = (await opened.value.store.query<{ n: number }>("SELECT count(*) AS n FROM pages"))[0]?.n ?? 0;
    const hasDeferredInWs = deferredPages.some((d) => d.workspaceId === wsId);
    if (existingCount === 0 && relFiles.has("workspace.json") && !hasDeferredInWs) {
      const restored = await restoreFromFiles(relFiles, { store: opened.value.store, assets });
      if (!restored.ok) return restored;
      appliedPages += restored.value.pages;
    } else {
      const inc = await applyIncrementalWorkspaceFiles(relFiles, { store: opened.value.store, assets });
      if (!inc.ok) return inc;
      appliedPages += inc.value.appliedPages;
    }
  }

  // 4. Eliminar páginas marcadas por lápida (T-044)
  const pagesToDeleteByWs = new Map<string, string[]>();
  for (const path of plan.toDeleteLocally) {
    const m = WS_DATA_FILE_RE.exec(path);
    if (!m) continue;
    const wsId = m[1]!;
    const pageId = m[2]!;
    if (deletedWsIds.has(wsId)) continue;
    const list = pagesToDeleteByWs.get(wsId) ?? [];
    if (!list.includes(pageId)) list.push(pageId);
    pagesToDeleteByWs.set(wsId, list);
  }

  for (const [wsId, pageIds] of [...pagesToDeleteByWs.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const opened = await deps.workspaces.open(wsId);
    if (!opened.ok) continue;
    await opened.value.store.transaction(async (tx) => {
      await tx.exec("PRAGMA defer_foreign_keys = ON");
      for (const pageId of pageIds) {
        await tx.exec("UPDATE pages SET parent_id = NULL WHERE parent_id = ?", [pageId]);
        await tx.exec("DELETE FROM page_text WHERE page_id = ?", [pageId]);
        await tx.exec("DELETE FROM pages WHERE id = ?", [pageId]);
      }
    });
    deletedPages += pageIds.length;
  }

  // 5. Aplicar preferencias portables (T-046)
  const prefsBytes = plan.toApplyLocally.get("app/preferences.json");
  if (prefsBytes) {
    try {
      const raw: unknown = JSON.parse(dec.decode(prefsBytes));
      const parsed = parsePortablePreferences(raw);
      await deps.onPreferencesApplied?.(toFlatPortablePreferences(parsed));
      preferencesApplied = true;
    } catch {
      // Archivo de preferencias dañado: se ignora sin abortar
    }
  }

  // 6. Aplicar el diccionario personal
  const dictBytes = plan.toApplyLocally.get(DICTIONARY_PATH);
  if (dictBytes) {
    try { await deps.onPersonalDictionaryApplied?.(parseWordList(new TextDecoder("utf-8", { fatal: true }).decode(dictBytes))); } catch { /* ilegible: se ignora sin abortar */ }
  }

  return ok({
    appliedWorkspaces,
    appliedPages,
    deletedPages,
    deletedWorkspaces,
    activeWorkspaceDeleted,
    deferredPages,
    preferencesApplied,
  });
}

/** Aplica una página remota diferida una vez que el editor activo terminó o guardó su edición (T-045). */
export async function applyDeferredPage(
  deps: Pick<ApplyRemoteSyncDeps, "workspaces" | "assetsFor">,
  deferred: DeferredRemotePage,
): Promise<Result<void>> {
  const opened = await deps.workspaces.open(deferred.workspaceId);
  if (!opened.ok) return opened;
  const relPath = `data/${deferred.pageId}.json`;
  const res = await applyIncrementalWorkspaceFiles(new Map([[relPath, deferred.bytes]]), {
    store: opened.value.store,
    assets: deps.assetsFor(opened.value.workspace.location),
  });
  return res.ok ? ok(undefined) : res;
}
