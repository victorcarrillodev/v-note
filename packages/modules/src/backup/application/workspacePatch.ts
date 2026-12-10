import * as Y from "yjs";
import { appError, err, newId, ok, systemClock, type AppError, type Result } from "@vnote/shared";
import {
  PROPERTY_TYPES,
  SearchIndex,
  VIEW_TYPES,
  blocksToPlainText,
  cleanDescription,
  indexPageLinksIn,
  parseCover,
  parseCoverCredit,
  parseDiagramDefaults,
  parseStyle,
  positionBetween,
  restoreDiagramDefaults,
  savePageDefaultStyle,
  sha256Hex,
  styleToText,
  toYjs,
  type AssetStore,
  type Block,
  type CoverCredit,
  type DiagramDefaults,
  type PageStyle,
  type SqlStore,
} from "@vnote/modules/content";
import { insertAssetNotes, validateAssetNotes, type AssetNoteRow } from "../domain/assetNotes";
import { insertDatabases, type DbFile, type RemindersFile } from "../domain/databases";
import { insertTags, validateTags, type TagsFile } from "../domain/tags";

const dec = new TextDecoder();
const KINDS = new Set(["note", "board", "database"]);
const isObj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v); // eslint-disable-line @typescript-eslint/no-explicit-any
const styleFrom = (v: unknown): PageStyle => (isObj(v) ? parseStyle(JSON.stringify(v)) : {});
const invalid = (message: string, details?: Record<string, unknown>) => err(appError("INVALID", message, details));

export type ParsedPageFile = {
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

export function parsePageFile(bytes: Uint8Array, expectedPath?: string): Result<ParsedPageFile, AppError> {
  const label = expectedPath ?? "data/pagina.json";
  let raw: unknown;
  try {
    raw = JSON.parse(dec.decode(bytes));
  } catch {
    return invalid(`${label} está dañado`);
  }
  if (!isObj(raw)) return invalid(`${label} no es un objeto válido`);
  if (typeof raw.id !== "string" || (expectedPath !== undefined && expectedPath !== `data/${raw.id}.json`)) {
    return invalid(`La ruta ${label} no coincide con el id de la página`);
  }
  if (typeof raw.title !== "string" || typeof raw.position !== "string" || !KINDS.has(raw.kind)) {
    return invalid(`La página ${raw.id} tiene campos inválidos`);
  }
  if (!Array.isArray(raw.blocks)) return invalid(`La página ${raw.id} no tiene una lista de bloques`);
  if (typeof raw.createdAt !== "number" || typeof raw.updatedAt !== "number") {
    return invalid(`La página ${raw.id} no tiene fechas válidas`);
  }
  const style = styleFrom(raw.style);
  if (raw.fullWidth === true && !style.spacing?.width) style.spacing = { ...style.spacing, width: "full" };
  const cover = typeof raw.cover === "string" && parseCover(raw.cover) !== null ? raw.cover : null;
  return ok({
    id: raw.id,
    parentId: raw.parentId ?? null,
    position: raw.position,
    title: raw.title,
    icon: raw.icon ?? null,
    cover,
    kind: raw.kind,
    favorite: raw.favorite === true,
    style,
    description: typeof raw.description === "string" ? cleanDescription(raw.description) : null,
    locked: raw.locked === true,
    coverCredit: cover?.startsWith("asset:") ? parseCoverCredit(raw.coverCredit) : null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    deletedAt: raw.deletedAt ?? null,
    deletedRootId: raw.deletedRootId ?? null,
    blocks: raw.blocks as Block[],
  });
}

function parseSingleDbFile(path: string, bytes: Uint8Array, knownPageIds: Set<string>): Result<DbFile, AppError> {
  let d: unknown;
  try {
    d = JSON.parse(dec.decode(bytes));
  } catch {
    return invalid(`${path} está dañado`);
  }
  if (!isObj(d) || typeof d.id !== "string" || path !== `databases/${d.id}.json`) {
    return invalid(`La ruta ${path} no coincide con el id de la base de datos`);
  }
  if (typeof d.name !== "string" || typeof d.createdAt !== "number" || typeof d.updatedAt !== "number") {
    return invalid(`${path} tiene campos inválidos`);
  }
  for (const ref of [d.pageId, d.hostPageId]) {
    if (ref !== null && ref !== undefined && (typeof ref !== "string" || !knownPageIds.has(ref))) {
      return invalid(`${path} apunta a una página que no existe`, { page: ref });
    }
  }
  if (!Array.isArray(d.properties) || !Array.isArray(d.views) || !Array.isArray(d.rows) || !Array.isArray(d.links)) {
    return invalid(`${path} está incompleto`);
  }
  const myProps = new Set<string>();
  for (const p of d.properties) {
    if (!isObj(p) || typeof p.id !== "string" || typeof p.name !== "string" || typeof p.position !== "string" || !isObj(p.config)) {
      return invalid(`${path} tiene una propiedad inválida`);
    }
    if (!PROPERTY_TYPES.includes(p.type)) return invalid(`${path} tiene una propiedad de tipo desconocido`);
    myProps.add(p.id);
  }
  for (const v of d.views) {
    if (!isObj(v) || typeof v.id !== "string" || typeof v.name !== "string" || typeof v.position !== "string" || !isObj(v.config)) {
      return invalid(`${path} tiene una vista inválida`);
    }
    if (!VIEW_TYPES.includes(v.type)) return invalid(`${path} tiene una vista de tipo desconocido`);
  }
  for (const r of d.rows) {
    if (!isObj(r) || typeof r.pageId !== "string" || !knownPageIds.has(r.pageId) || typeof r.position !== "string" || typeof r.createdAt !== "number" || typeof r.updatedAt !== "number" || !isObj(r.values)) {
      return invalid(`${path} tiene una fila inválida`);
    }
  }
  for (const l of d.links) {
    if (!isObj(l) || typeof l.propertyId !== "string" || !myProps.has(l.propertyId) || !knownPageIds.has(l.from) || !knownPageIds.has(l.to)) {
      return invalid(`${path} tiene un vínculo inválido`);
    }
  }
  return ok(d as DbFile);
}

function parseRemindersFile(bytes: Uint8Array, knownPageIds: Set<string>, knownDbIds: Set<string>): Result<RemindersFile, AppError> {
  let r: unknown;
  try {
    r = JSON.parse(dec.decode(bytes));
  } catch {
    return invalid("reminders.json está dañado");
  }
  if (!isObj(r) || !Array.isArray(r.tasks) || !Array.isArray(r.states)) return invalid("reminders.json está incompleto");
  for (const t of r.tasks) {
    if (!isObj(t) || typeof t.id !== "string" || !["checkbox", "card", "row"].includes(t.source) || typeof t.pageId !== "string" || !knownPageIds.has(t.pageId) || typeof t.title !== "string") {
      return invalid("reminders.json tiene una tarea inválida");
    }
    if (t.databaseId != null && !knownDbIds.has(t.databaseId)) {
      return invalid("reminders.json tiene una tarea de una base que no existe");
    }
  }
  for (const s of r.states) {
    if (!isObj(s) || typeof s.taskId !== "string" || typeof s.occurrence !== "string" || !["fired", "snoozed", "dismissed"].includes(s.state)) {
      return invalid("reminders.json tiene un estado de aviso inválido");
    }
  }
  return ok(r as RemindersFile);
}

export type WorkspacePatchResult = {
  updatedPageIds: string[];
  removedPageIds: string[];
};

/**
 * Aplica de forma incremental y atómica un subconjunto de cambios (`put` y `remove`) sobre un espacio SQLite abierto.
 * Usa `ON CONFLICT(id) DO UPDATE` sobre `pages` para NO disparar `ON DELETE CASCADE` sobre filas de bases de datos o visitas.
 */
export async function applyWorkspacePatch(
  target: { store: SqlStore; assets: AssetStore },
  ops: { put: ReadonlyMap<string, Uint8Array>; remove: readonly string[] },
): Promise<Result<WorkspacePatchResult, AppError>> {
  const existingPages = await target.store.query<{ id: string }>("SELECT id FROM pages");
  const existingDbs = await target.store.query<{ id: string }>("SELECT id FROM databases");

  const removedSet = new Set(ops.remove);
  const removedPageIds: string[] = [];
  const removedDbIds: string[] = [];
  for (const p of ops.remove) {
    if (p.startsWith("data/") && p.endsWith(".json")) removedPageIds.push(p.slice("data/".length, -".json".length));
    else if (p.startsWith("databases/") && p.endsWith(".json")) removedDbIds.push(p.slice("databases/".length, -".json".length));
  }

  const pagesToUpsert: ParsedPageFile[] = [];
  const assetsToPut: [string, Uint8Array][] = [];
  for (const [path, bytes] of ops.put) {
    if (path.startsWith("data/") && path.endsWith(".json")) {
      const parsed = parsePageFile(bytes, path);
      if (!parsed.ok) return parsed;
      pagesToUpsert.push(parsed.value);
    } else if (path.startsWith("assets/")) {
      const hash = path.slice("assets/".length);
      if ((await sha256Hex(bytes)) !== hash) {
        return invalid(`El adjunto ${hash} está dañado (su contenido no coincide con su huella)`);
      }
      assetsToPut.push([hash, bytes]);
    }
  }

  const knownPageIds = new Set<string>(existingPages.map((r) => r.id));
  for (const id of removedPageIds) knownPageIds.delete(id);
  for (const p of pagesToUpsert) knownPageIds.add(p.id);

  const dbsToUpsert: DbFile[] = [];
  for (const [path, bytes] of ops.put) {
    if (!path.startsWith("databases/") || !path.endsWith(".json")) continue;
    const parsed = parseSingleDbFile(path, bytes, knownPageIds);
    if (!parsed.ok) return parsed;
    dbsToUpsert.push(parsed.value);
  }

  const knownDbIds = new Set<string>(existingDbs.map((r) => r.id));
  for (const id of removedDbIds) knownDbIds.delete(id);
  for (const d of dbsToUpsert) knownDbIds.add(d.id);

  let remindersToSet: RemindersFile | null | undefined = undefined;
  if (ops.put.has("reminders.json")) {
    const parsed = parseRemindersFile(ops.put.get("reminders.json")!, knownPageIds, knownDbIds);
    if (!parsed.ok) return parsed;
    remindersToSet = parsed.value;
  } else if (removedSet.has("reminders.json")) {
    remindersToSet = null;
  }

  let tagsToSet: TagsFile | null | undefined = undefined;
  if (ops.put.has("tags.json")) {
    let raw: unknown;
    try { raw = JSON.parse(dec.decode(ops.put.get("tags.json")!)); } catch { return invalid("tags.json está dañado"); }
    const validated = validateTags(raw, knownPageIds);
    if (!validated.ok) return validated;
    tagsToSet = validated.value;
  } else if (removedSet.has("tags.json")) {
    tagsToSet = null;
  }

  let assetNotesToSet: AssetNoteRow[] | undefined = undefined;
  if (ops.put.has("asset-notes.json")) {
    let raw: unknown;
    try { raw = JSON.parse(dec.decode(ops.put.get("asset-notes.json")!)); } catch { return invalid("asset-notes.json está dañado"); }
    const validated = validateAssetNotes(raw);
    if (!validated.ok) return validated;
    assetNotesToSet = validated.value;
  } else if (removedSet.has("asset-notes.json")) {
    assetNotesToSet = [];
  }

  let diagramDefaultsToSet: DiagramDefaults | undefined = undefined;
  if (ops.put.has("diagram-defaults.json")) {
    let raw: unknown;
    try { raw = JSON.parse(dec.decode(ops.put.get("diagram-defaults.json")!)); } catch { return invalid("diagram-defaults.json está dañado"); }
    const dd = parseDiagramDefaults(raw);
    if (!dd.ok) return dd;
    diagramDefaultsToSet = dd.value;
  } else if (removedSet.has("diagram-defaults.json")) {
    diagramDefaultsToSet = {};
  }

  let pageDefaultToSet: PageStyle | undefined = undefined;
  if (ops.put.has("page-defaults.json")) {
    try { pageDefaultToSet = styleFrom(JSON.parse(dec.decode(ops.put.get("page-defaults.json")!))); } catch { pageDefaultToSet = {}; }
  } else if (removedSet.has("page-defaults.json")) {
    pageDefaultToSet = {};
  }

  try {
    for (const [, bytes] of assetsToPut) await target.assets.put(bytes);
    const index = new SearchIndex(target.store, systemClock);
    await target.store.transaction(async (tx) => {
      await tx.exec("PRAGMA defer_foreign_keys = ON");

      for (const p of pagesToUpsert) {
        await tx.exec(
          `INSERT INTO pages(id, parent_id, position, title, icon, cover, kind, favorite, style, description, locked, cover_credit, created_at, updated_at, deleted_at, deleted_root_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             parent_id = excluded.parent_id,
             position = excluded.position,
             title = excluded.title,
             icon = excluded.icon,
             cover = excluded.cover,
             kind = excluded.kind,
             favorite = excluded.favorite,
             style = excluded.style,
             description = excluded.description,
             locked = excluded.locked,
             cover_credit = excluded.cover_credit,
             created_at = excluded.created_at,
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at,
             deleted_root_id = excluded.deleted_root_id`,
          [
            p.id, p.parentId, p.position, p.title, p.icon, p.cover, p.kind, p.favorite ? 1 : 0,
            styleToText(p.style), p.description, p.locked ? 1 : 0,
            p.coverCredit ? JSON.stringify(p.coverCredit) : null,
            p.createdAt, p.updatedAt, p.deletedAt, p.deletedRootId,
          ],
        );
        await tx.exec("DELETE FROM page_docs WHERE page_id = ?", [p.id]);
        if (p.blocks.length) {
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

      for (const id of removedPageIds) {
        await tx.exec("DELETE FROM page_text WHERE page_id = ?", [id]);
        await tx.exec("DELETE FROM pages WHERE id = ?", [id]);
      }

      // Evita referencias huérfanas si un equipo borró un padre mientras otro agregó una subpágina.
      await tx.exec("UPDATE pages SET parent_id = NULL WHERE parent_id IS NOT NULL AND parent_id NOT IN (SELECT id FROM pages)");

      for (const id of removedDbIds) {
        await tx.exec("DELETE FROM databases WHERE id = ?", [id]);
      }
      for (const db of dbsToUpsert) {
        await tx.exec("DELETE FROM databases WHERE id = ?", [db.id]);
        await insertDatabases(tx, [db], null);
      }

      if (remindersToSet !== undefined) {
        await tx.exec("DELETE FROM tasks");
        await tx.exec("DELETE FROM reminder_state");
        if (remindersToSet) await insertDatabases(tx, [], remindersToSet);
      }

      if (tagsToSet !== undefined) {
        await tx.exec("DELETE FROM tags");
        await insertTags(tx, tagsToSet);
      }

      if (assetNotesToSet !== undefined) {
        await tx.exec("DELETE FROM asset_notes");
        await insertAssetNotes(tx, assetNotesToSet);
      }

      if (diagramDefaultsToSet !== undefined) {
        await tx.exec("DELETE FROM meta WHERE key IN ('diagram.default.shape', 'diagram.default.edge')");
        await restoreDiagramDefaults(tx, diagramDefaultsToSet);
      }

      if (pageDefaultToSet !== undefined) {
        await savePageDefaultStyle(tx, pageDefaultToSet);
      }
    });

    return ok({ updatedPageIds: pagesToUpsert.map((p) => p.id), removedPageIds });
  } catch (e) {
    return invalid("No se pudieron aplicar los cambios incrementales del espacio", {
      cause: e instanceof Error ? e.message : String(e),
    });
  }
}

function formatConflictStamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/**
 * Conserva sin pérdida la versión desplazada de una página editada concurrentemente sin red en dos equipos,
 * guardándola como una página hermana `"<Título> (conflicto <fecha>)"`.
 */
export async function saveConflictCopyPage(
  store: SqlStore,
  displacedPageJson: Uint8Array,
  nowMs: number,
): Promise<Result<{ id: string; title: string }, AppError>> {
  const parsed = parsePageFile(displacedPageJson);
  if (!parsed.ok) return parsed;
  const p = parsed.value;
  const id = newId();
  const baseTitle = p.title.trim() || "Sin título";
  const title = `${baseTitle} (conflicto ${formatConflictStamp(p.updatedAt || nowMs)})`;

  try {
    const index = new SearchIndex(store, systemClock);
    await store.transaction(async (tx) => {
      let parentId: string | null = p.parentId;
      if (parentId !== null) {
        const parentExists = await tx.query("SELECT 1 FROM pages WHERE id = ? AND deleted_at IS NULL", [parentId]);
        if (parentExists.length === 0) parentId = null;
      }
      const last = await tx.query<{ position: string }>(
        "SELECT position FROM pages WHERE parent_id IS ? AND deleted_at IS NULL ORDER BY position DESC LIMIT 1",
        [parentId],
      );
      const position = positionBetween(last[0]?.position ?? null, null);
      await tx.exec(
        `INSERT INTO pages(id, parent_id, position, title, icon, cover, kind, favorite, style, description, locked, cover_credit, created_at, updated_at, deleted_at, deleted_root_id)
         VALUES (?, ?, ?, ?, ?, ?, 'note', 0, ?, ?, 0, ?, ?, ?, NULL, NULL)`,
        [
          id, parentId, position, title, p.icon, p.cover,
          styleToText(p.style), p.description,
          p.coverCredit ? JSON.stringify(p.coverCredit) : null,
          nowMs, nowMs,
        ],
      );
      if (p.blocks.length) {
        const doc = new Y.Doc();
        toYjs(p.blocks, doc.getXmlFragment("doc"));
        await tx.exec(
          "INSERT INTO page_docs(page_id, seq, kind, data, created_at) VALUES (?, 0, 'snapshot', ?, ?)",
          [id, Y.encodeStateAsUpdate(doc), nowMs],
        );
      }
      await index.upsertIn(tx, id, title, blocksToPlainText(p.blocks));
      await indexPageLinksIn(tx, id, p.blocks);
    });
    return ok({ id, title });
  } catch (e) {
    return invalid("No se pudo guardar la copia en conflicto", { cause: e instanceof Error ? e.message : String(e) });
  }
}
