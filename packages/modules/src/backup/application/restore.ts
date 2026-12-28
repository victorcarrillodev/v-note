import { parseDiagramDefaults, restoreDiagramDefaults, type DiagramDefaults } from "@vnote/modules/content";
import type { LooseJson } from "../domain/looseJson";
import * as Y from "yjs";
import { appError, err, ok, type AppError, type Result } from "@vnote/shared";
import type { AssetStore } from "@vnote/modules/content";
import { sha256Hex } from "@vnote/modules/content";
import type { SqlStore } from "@vnote/modules/content";
import { toYjs } from "@vnote/modules/content";
import { blocksToPlainText } from "@vnote/modules/content";
import { SearchIndex } from "@vnote/modules/content";
import { indexPageLinksIn } from "@vnote/modules/content";
import { systemClock } from "@vnote/shared";
import { FORMAT_VERSION } from "../domain/serialize";
import { insertTags, validateTags, type TagsFile } from "../domain/tags";
import { insertAssetNotes, validateAssetNotes, type AssetNoteRow } from "../domain/assetNotes";
import { insertStickies, validateStickies, type StickiesBackup } from "../domain/stickies";
import { insertDatabases, validateDatabases, type DbFile, type RemindersFile } from "../domain/databases";
import type { BackupError, CommitSummary, GitHubClient } from "./destinations/githubClient";
import { parseStyle, styleToText, type PageStyle } from "@vnote/modules/content";
import { parseCover, parseCoverCredit } from "@vnote/modules/content";
import { cleanDescription } from "@vnote/modules/content";
import { savePageDefaultStyle } from "@vnote/modules/content";
import { mergeWorkspaceWords } from "@vnote/modules/spellcheck";
import { WORKSPACE_DICTIONARY_FILE } from "../domain/syncMerge";
import { wordsFrom, type ParsedPage } from "./remotePageRows";

const dec = new TextDecoder();
const KINDS = new Set(["note", "board", "database"]);
const invalid = (message: string, details?: Record<string, unknown>) => err(appError("INVALID", message, details));
const fromBackupError = (e: BackupError): Result<never> => err(appError("STORAGE", e.message, { kind: e.kind }));

/** Respaldos disponibles (commits) del repositorio, el más reciente primero. */
export async function listBackups(client: GitHubClient, branch: string): Promise<Result<CommitSummary[]>> {
  const head = await client.getHead(branch);
  if (!head.ok) return fromBackupError(head.error);
  if (head.value === null) return ok([]);
  const r = await client.listCommits(branch, 50);
  return r.ok ? ok(r.value) : fromBackupError(r.error);
}

const NEEDED = (p: string) => p === "workspace.json" || p === "page-defaults.json" || p === WORKSPACE_DICTIONARY_FILE || p === "trash.json" || p === "reminders.json" || p === "tags.json" || p === "asset-notes.json" || p === "stickies.json" || p === "diagram-defaults.json" || p.startsWith("databases/") || p.startsWith("data/") || p.startsWith("assets/");

/** Descarga de un commit los archivos necesarios para restaurar (no los Markdown, que son solo de lectura). */
export async function readBackup(client: GitHubClient, commitSha: string): Promise<Result<Map<string, Uint8Array>>> {
  const commit = await client.getCommit(commitSha);
  if (!commit.ok) return fromBackupError(commit.error);
  const tree = await client.listTree(commit.value.treeSha);
  if (!tree.ok) return fromBackupError(tree.error);
  const files = new Map<string, Uint8Array>();
  for (const [path, sha] of [...tree.value].filter(([p]) => NEEDED(p)).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const blob = await client.getBlob(sha);
    if (!blob.ok) return fromBackupError(blob.error);
    files.set(path, blob.value);
  }
  return ok(files);
}

type PageData = ParsedPage;

function parseJson(bytes: Uint8Array | undefined, what: string): Result<LooseJson> {
  if (!bytes) return invalid(`Falta ${what} en el respaldo`);
  try {
    const v = JSON.parse(dec.decode(bytes));
    return v && typeof v === "object" ? ok(v) : invalid(`${what} no es un objeto válido`);
  } catch {
    return invalid(`${what} está dañado`);
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Estilo de un respaldo (objeto): pasa por el mismo saneado que el guardado; cualquier otra cosa da `{}`. */
const styleFrom = (v: unknown): PageStyle => (isRecord(v) ? parseStyle(JSON.stringify(v)) : {});

/** Valida TODO el respaldo antes de escribir nada. Los campos de estilo dañados se descartan sin abortar (RNF-5). */
export async function validateBackup(files: Map<string, Uint8Array>): Promise<Result<{ diagramDefaults: DiagramDefaults; pageDefaultStyle: PageStyle; pages: PageData[]; assets: [string, Uint8Array][]; databases: DbFile[]; reminders: RemindersFile | null; tags: TagsFile | null; assetNotes: AssetNoteRow[]; stickies: StickiesBackup; words: string[] | undefined }>> {
  const ws = parseJson(files.get("workspace.json"), "workspace.json");
  if (!ws.ok) return ws;
  if (typeof ws.value.formatVersion !== "number") return invalid("workspace.json no indica la versión del formato");
  const formatVersion = ws.value.formatVersion;
  if (formatVersion > FORMAT_VERSION) {
    return err(appError("UNSUPPORTED_VERSION", "Este respaldo es de una versión más nueva de la aplicación", { found: ws.value.formatVersion, supported: FORMAT_VERSION }));
  }

  const pages: PageData[] = [];
  for (const [path, bytes] of files) {
    if (!path.startsWith("data/")) continue;
    const d = parseJson(bytes, path);
    if (!d.ok) return d;
    const p = d.value;
    if (typeof p.id !== "string" || path !== `data/${p.id}.json`) return invalid(`La ruta ${path} no coincide con el id de la página`);
    if (typeof p.title !== "string" || typeof p.position !== "string" || !KINDS.has(p.kind)) return invalid(`La página ${p.id} tiene campos inválidos`);
    if (!Array.isArray(p.blocks)) return invalid(`La página ${p.id} no tiene una lista de bloques`);
    if (typeof p.createdAt !== "number" || typeof p.updatedAt !== "number") return invalid(`La página ${p.id} no tiene fechas válidas`);
    // v1 guardaba el ancho completo aparte; desde la v2 vive en el estilo (CL-14).
    const style = styleFrom(p.style);
    if (formatVersion < 2 && p.fullWidth === true) style.spacing = { ...style.spacing, width: "full" };
    const cover = typeof p.cover === "string" && parseCover(p.cover) !== null ? p.cover : null;
    pages.push({
      id: p.id, parentId: p.parentId ?? null, position: p.position, title: p.title, icon: p.icon ?? null, cover, kind: p.kind,
      favorite: p.favorite === true, style, description: typeof p.description === "string" ? cleanDescription(p.description) : null,
      locked: p.locked === true, coverCredit: cover?.startsWith("asset:") ? parseCoverCredit(p.coverCredit) : null,
      createdAt: p.createdAt, updatedAt: p.updatedAt, deletedAt: p.deletedAt ?? null, deletedRootId: p.deletedRootId ?? null, blocks: p.blocks,
    });
  }
  const byId = new Map(pages.map((p) => [p.id, p]));
  if (byId.size !== pages.length) return invalid("Hay páginas con el mismo id");
  for (const p of pages) {
    if (p.parentId !== null && !byId.has(p.parentId)) return invalid(`La página ${p.id} apunta a un padre que no existe`, { parentId: p.parentId });
    let cur: PageData | undefined = p, steps = 0;
    while (cur?.parentId) { cur = byId.get(cur.parentId); if (++steps > pages.length) return invalid("La jerarquía de páginas tiene un ciclo"); }
  }

  const assets: [string, Uint8Array][] = [];
  for (const [path, bytes] of files) {
    if (!path.startsWith("assets/")) continue;
    const hash = path.slice("assets/".length);
    if ((await sha256Hex(bytes)) !== hash) return invalid(`El adjunto ${hash} está dañado (su contenido no coincide con su huella)`);
    assets.push([hash, bytes]);
  }

  const parsed: { path: string; data: unknown }[] = [];
  for (const [path, bytes] of [...files].filter(([p]) => p.startsWith("databases/")).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const d = parseJson(bytes, path);
    if (!d.ok) return d;
    parsed.push({ path, data: d.value });
  }
  let remindersRaw: unknown;
  if (files.has("reminders.json")) {
    const r = parseJson(files.get("reminders.json"), "reminders.json");
    if (!r.ok) return r;
    remindersRaw = r.value;
  }
  const dbs = validateDatabases(parsed, remindersRaw, new Set(pages.map((p) => p.id)));
  if (!dbs.ok) return dbs;
  let tagsRaw: unknown;
  if (files.has("tags.json")) {
    const r = parseJson(files.get("tags.json"), "tags.json");
    if (!r.ok) return r;
    tagsRaw = r.value;
  }
  const tags = validateTags(tagsRaw, new Set(pages.map((p) => p.id)));
  if (!tags.ok) return tags;
  let notesRaw: unknown;
  if (files.has("asset-notes.json")) {
    const r = parseJson(files.get("asset-notes.json"), "asset-notes.json");
    if (!r.ok) return r;
    notesRaw = r.value;
  }
  const assetNotes = validateAssetNotes(notesRaw);
  if (!assetNotes.ok) return assetNotes;
  let stickiesRaw: unknown;
  if (files.has("stickies.json")) {
    const r = parseJson(files.get("stickies.json"), "stickies.json");
    if (!r.ok) return r;
    stickiesRaw = r.value;
  }
  const stickies = validateStickies(stickiesRaw);
  if (!stickies.ok) return stickies;
  let diagramDefaults: DiagramDefaults = {};
  if (files.has("diagram-defaults.json")) {
    const r = parseJson(files.get("diagram-defaults.json"), "diagram-defaults.json");
    if (!r.ok) return r;
    const dd = parseDiagramDefaults(r.value);
    if (!dd.ok) return dd;
    diagramDefaults = dd.value;
  }
  let pageDefaultStyle: PageStyle = {};
  if (files.has("page-defaults.json")) {
    try { pageDefaultStyle = styleFrom(JSON.parse(dec.decode(files.get("page-defaults.json")))); } catch { /* dañado: se ignora */ }
  }
  return ok({ pageDefaultStyle, pages, assets, databases: dbs.value.databases, reminders: dbs.value.reminders, tags: tags.value, assetNotes: assetNotes.value, stickies: stickies.value, diagramDefaults, words: wordsFrom(files) });
}

async function writeValidatedWorkspace(
  validated: Extract<Awaited<ReturnType<typeof validateBackup>>, { ok: true }>["value"],
  target: { store: SqlStore; assets: AssetStore },
  opts: { clearExisting: boolean },
): Promise<Result<{ pages: number; assets: number }, AppError>> {
  try {
    for (const [, bytes] of validated.assets) await target.assets.put(bytes);
    const index = new SearchIndex(target.store, systemClock);
    await target.store.transaction(async (tx) => {
      await tx.exec("PRAGMA defer_foreign_keys = ON");
      // El historial de versiones no viaja en el respaldo: se guarda antes de borrar (la cascada lo eliminaría) y vuelve para las páginas restauradas.
      type SnapRow = { id: string; page_id: string; created_at: number; content: Uint8Array; source_device_name: string | null; source_kind: string | null };
      const history = opts.clearExisting ? await tx.query<SnapRow>("SELECT id, page_id, created_at, content, source_device_name, source_kind FROM page_snapshots") : [];
      if (opts.clearExisting) {
        await tx.exec("DELETE FROM page_text");
        await tx.exec("DELETE FROM reminder_state");
        await tx.exec("DELETE FROM asset_notes");
        await tx.exec("DELETE FROM tags");
        await tx.exec("DELETE FROM databases");
        await tx.exec("DELETE FROM links");
        await tx.exec("DELETE FROM tasks");
        await tx.exec("DELETE FROM page_docs");
        await tx.exec("DELETE FROM pages");
        await tx.exec("DELETE FROM meta WHERE key IN ('diagram.default.shape', 'diagram.default.edge', 'page.default.style')");
      }
      for (const p of validated.pages) {
        await tx.exec(
          "INSERT INTO pages(id, parent_id, position, title, icon, cover, kind, favorite, style, description, locked, cover_credit, created_at, updated_at, deleted_at, deleted_root_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [p.id, p.parentId, p.position, p.title, p.icon, p.cover, p.kind, p.favorite ? 1 : 0, styleToText(p.style), p.description, p.locked ? 1 : 0, p.coverCredit ? JSON.stringify(p.coverCredit) : null, p.createdAt, p.updatedAt, p.deletedAt, p.deletedRootId],
        );
        if (p.blocks.length) {
          const doc = new Y.Doc();
          toYjs(p.blocks, doc.getXmlFragment("doc"));
          await tx.exec("INSERT INTO page_docs(page_id, seq, kind, data, created_at) VALUES (?, 0, 'snapshot', ?, ?)", [p.id, Y.encodeStateAsUpdate(doc), p.updatedAt]);
        }
        await index.upsertIn(tx, p.id, p.title, blocksToPlainText(p.blocks));
        await indexPageLinksIn(tx, p.id, p.blocks); // las menciones vuelven a ser enlaces
      }
      await insertDatabases(tx, validated.databases, validated.reminders);
      await insertTags(tx, validated.tags);
      await insertAssetNotes(tx, validated.assetNotes);
      await insertStickies(tx, validated.stickies);
      await restoreDiagramDefaults(tx, validated.diagramDefaults);
      await savePageDefaultStyle(tx, validated.pageDefaultStyle);
      if (validated.words) await mergeWorkspaceWords(tx, validated.words); // se une a lo que haya: nunca se pierde una palabra
      const restored = new Set(validated.pages.map((p) => p.id));
      for (const h of history) {
        if (restored.has(h.page_id)) {
          await tx.exec(
            "INSERT INTO page_snapshots(id, page_id, created_at, content, source_device_name, source_kind) VALUES (?, ?, ?, ?, ?, ?)",
            [h.id, h.page_id, h.created_at, h.content, h.source_device_name, h.source_kind],
          );
        }
      }
    });
    return ok({ pages: validated.pages.length, assets: validated.assets.length });
  } catch (e) {
    return invalid("No se pudo reconstruir el espacio a partir del respaldo", { cause: e instanceof Error ? e.message : String(e) });
  }
}

/**
 * Reconstruye un espacio de trabajo en un destino VACÍO a partir de los archivos de un respaldo.
 * Primero valida todo; si algo falla no se escribe nada. Nunca sobrescribe un espacio con contenido (constitución, art. 5).
 */
export async function restoreFromFiles(files: Map<string, Uint8Array>, target: { store: SqlStore; assets: AssetStore }): Promise<Result<{ pages: number; assets: number }, AppError>> {
  const v = await validateBackup(files);
  if (!v.ok) return v;

  const existing = (await target.store.query<{ n: number }>("SELECT count(*) AS n FROM pages"))[0]?.n ?? 0;
  if (existing > 0) return err(appError("NEEDS_CONFIRMATION", "El espacio de destino ya tiene contenido; restaurar sobre él exige confirmación explícita"));

  return writeValidatedWorkspace(v.value, target, { clearExisting: false });
}

/**
 * Actualiza atómicamente in-place un espacio ya vinculado por `id` con los archivos validados del respaldo/sincronización.
 * Si la validación falla, el espacio existente queda intacto.
 */
export async function overwriteFromFiles(files: Map<string, Uint8Array>, target: { store: SqlStore; assets: AssetStore }): Promise<Result<{ pages: number; assets: number }, AppError>> {
  const v = await validateBackup(files);
  if (!v.ok) return v;
  return writeValidatedWorkspace(v.value, target, { clearExisting: true });
}
