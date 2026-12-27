import * as Y from "yjs";
import type { LooseJson } from "../domain/looseJson";
import { appError, err, ok, type Result } from "@vnote/shared";
import {
  blocksToPlainText,
  cleanDescription,
  indexPageLinksIn,
  parseCover,
  parseCoverCredit,
  parseStyle,
  SearchIndex,
  styleToText,
  toYjs,
  type Block,
  type CoverCredit,
  type PageStyle,
  type SqlExecutor,
} from "@vnote/modules/content";
import { parseWordList } from "@vnote/modules/spellcheck";
import { type DbFile } from "../domain/databases";
import { WORKSPACE_DICTIONARY_FILE } from "../domain/syncMerge";

// Lectura y escritura en SQLite de páginas y bases de datos que llegan del remoto (spec 013, T-008: movido sin cambios desde applyRemoteSync.ts).

export const dec = new TextDecoder();
const KINDS = new Set(["note", "board", "database"]);
export const DATA_FILE_RE = /^data\/([^/]+)\.json$/;

export const invalid = (message: string, details?: Record<string, unknown>) =>
  err(appError("INVALID", message, details));

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const styleFrom = (v: unknown): PageStyle => (isRecord(v) ? parseStyle(JSON.stringify(v)) : {});

/** Palabras de un diccionario del respaldo; si falta o es ilegible se ignora sin abortar. */
export function wordsFrom(files: ReadonlyMap<string, Uint8Array>, path = WORKSPACE_DICTIONARY_FILE): string[] | undefined {
  const raw = files.get(path);
  if (!raw) return undefined;
  try { return parseWordList(new TextDecoder("utf-8", { fatal: true }).decode(raw)); } catch { return undefined; }
}

export type ParsedPage = {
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

export function parseJsonObject(bytes: Uint8Array, what: string): Result<LooseJson> {
  try {
    const parsed = JSON.parse(dec.decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? ok(parsed)
      : invalid(`${what} no es un objeto válido`);
  } catch {
    return invalid(`${what} está dañado`);
  }
}

export function parsePageEntry(path: string, bytes: Uint8Array, formatVersion: number): Result<ParsedPage> {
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

export async function upsertPageInTx(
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

export async function upsertDatabaseInTx(tx: SqlExecutor, d: DbFile): Promise<void> {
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
