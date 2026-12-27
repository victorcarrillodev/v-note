// Pegar bloques en otro espacio (spec 018, RF-26 y RF-27): duplica las bases de datos que usan y copia sus adjuntos.
import * as Y from "yjs";
import { appError, err, newId, ok, type Clock, type Result } from "@vnote/shared";
import { AssetNotesService, type AssetNote } from "../../assets/domain/assetNotes";
import type { AssetStore } from "../../assets/domain/assetStore";
import { searchBodyIn } from "../../assets/domain/assetText";
import { assetRefsIn } from "../../assets/domain/gc";
import { ViewService, type View } from "../../databases/application/viewService";
import { DatabaseService, type DatabaseInfo, type DbRow, type Property } from "../../databases/domain/databaseService";
import { COMPUTED_TYPES } from "../../databases/domain/values";
import type { SqlExecutor, SqlStore } from "../../db/ports/sqlStore";
import { DocStore } from "../../docs/domain/docStore";
import { referencedNames } from "../../formulas/domain/dependencies";
import { isErrorValue } from "../../formulas/domain/engine";
import { indexPageLinksIn } from "../../links/domain/linkIndex";
import { PagesRepo, type Page } from "../../pages/domain/pagesRepo";
import { positionBetween } from "../../pages/domain/positions";
import { SearchIndex } from "../../search/domain/searchIndex";
import { TaskService } from "../../tasks/application/taskService";
import { indexPageTasksIn } from "../../tasks/domain/taskIndex";
import { fromYjs } from "../domain/fromYjs";
import type { Block } from "../domain/types";
import { setBlockProps } from "../domain/updateProps";

/** Lo que se lee de un bloque: sirve igual para los del editor y para los canónicos (el contenido no se toca). */
export type ImportableBlock = { type: string; props: Record<string, unknown>; children: ImportableBlock[] };
export type ImportedBlocks<B> = {
  /** Los mismos bloques, apuntando a las bases copiadas. */
  blocks: B[];
  copiedDatabases: number;
  /** Bases que ya no existen en el origen o están en su papelera: sus bloques quedan como estaban. */
  missingDatabases: string[];
  /** Adjuntos que el origen no tiene. */
  missingAssets: string[];
  /** Nombres de las propiedades que pasaron a valor fijo porque dependían de una base que no se copió. */
  flattenedProperties: string[];
};

/** Id del origen → id de su copia (bases, propiedades, vistas y páginas). */
type Ids = Map<string, string>;
type Base = { info: DatabaseInfo; name: string; props: Property[]; views: View[]; rows: DbRow[]; times: Map<string, { created_at: number; updated_at: number }> };
type RowPage = { page: Page; doc: Y.Doc; blocks: Block[] };
type Plan = { ids: Ids; bases: Base[]; pages: Map<string, RowPage>; missing: Set<string> };

const flat = (blocks: ImportableBlock[]): ImportableBlock[] => blocks.flatMap((b) => [b, ...flat(b.children)]);

/** Cambia, a cualquier profundidad, los textos que son un id copiado. Los ids son UUID: no chocan con lo que escribe la persona. */
function remap<T>(value: T, ids: Ids): T {
  if (typeof value === "string") return (ids.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((v) => remap(v, ids)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v, ids)])) as T;
  return value;
}

/** El JSON de una gráfica ligada a una base (`charts` define el formato; `content` no puede importarlo). */
function linkedChart(b: ImportableBlock): { source: { databaseId: string } } | null {
  if (b.type !== "chart") return null;
  try {
    const chart = JSON.parse(String(b.props.data)) as { source?: { databaseId?: unknown } } | null;
    return typeof chart?.source?.databaseId === "string" ? (chart as { source: { databaseId: string } }) : null;
  } catch {
    return null; // gráfica nueva o ilegible: no enlaza nada
  }
}

const databaseOf = (b: ImportableBlock): unknown => (b.type === "databaseView" ? b.props.databaseId : linkedChart(b)?.source.databaseId);
const databasesIn = (blocks: ImportableBlock[]): string[] => flat(blocks).map(databaseOf).filter((id): id is string => typeof id === "string" && id !== "");

/** Propiedades que cambian en un bloque ligado a una base copiada; `null` si no hay que tocarlo. */
function relinked(b: ImportableBlock, ids: Ids): Record<string, unknown> | null {
  if (!ids.has(String(databaseOf(b)))) return null;
  if (b.type === "databaseView") return { databaseId: remap(b.props.databaseId, ids), viewId: remap(b.props.viewId, ids) };
  const chart = linkedChart(b)!;
  return { data: JSON.stringify({ ...chart, source: remap(chart.source, ids) }) };
}
const relinkAll = <B extends ImportableBlock>(blocks: B[], ids: Ids): B[] =>
  blocks.map((b) => ({ ...b, props: { ...b.props, ...relinked(b, ids) }, children: relinkAll(b.children, ids) }));

/** Lee del origen las bases que usan los bloques y, en cadena, las que usan los documentos de sus filas. Nunca escribe. */
async function readSource(blocks: ImportableBlock[], store: SqlStore, clock: Clock): Promise<Plan> {
  const dbs = new DatabaseService(store, clock), views = new ViewService(store), repo = new PagesRepo(store, clock), docs = new DocStore(store, clock);
  const plan: Plan = { ids: new Map(), bases: [], pages: new Map(), missing: new Set() };
  const { ids } = plan;
  const queue = databasesIn(blocks);
  for (const id of queue) { // la cola crece mientras se recorre
    if (ids.has(id) || plan.missing.has(id)) continue;
    const found = await dbs.getDatabase(id);
    const homeId = found.ok ? (found.value.pageId ?? found.value.hostPageId) : null;
    const home = homeId ? await repo.get(homeId) : null;
    if (!found.ok || (home?.ok && home.value.deletedAt !== null)) { plan.missing.add(id); continue; }
    const info = found.value;
    const times = await store.query<{ page_id: string; created_at: number; updated_at: number }>("SELECT page_id, created_at, updated_at FROM db_rows WHERE database_id = ?", [id]);
    const base: Base = {
      info, name: info.pageId && home?.ok ? home.value.title : info.name,
      props: await dbs.listProperties(id), views: await views.list(id), rows: await dbs.getRows(id), times: new Map(times.map((t) => [t.page_id, t])),
    };
    plan.bases.push(base);
    for (const x of [id, ...base.props.map((p) => p.id), ...base.views.map((v) => v.id)]) ids.set(x, newId());
    for (const { pageId } of base.rows) {
      if (ids.has(pageId)) continue; // una fila puede estar en varias bases (CL-34)
      const page = await repo.get(pageId);
      if (!page.ok) throw new Error(page.error.message);
      const doc = await docs.loadIn(store, pageId);
      const inner = fromYjs(doc.getXmlFragment("doc"));
      ids.set(pageId, newId());
      plan.pages.set(pageId, { page: page.value, doc, blocks: inner });
      queue.push(...databasesIn(inner));
      const own = page.value.kind === "note" ? null : await dbs.findByPage(pageId); // la fila es, a su vez, una base completa
      if (own) queue.push(own.id);
    }
  }
  return plan;
}

const FIXED_TYPES: Record<string, Property["type"]> = { number: "number", boolean: "checkbox", object: "date" };

/**
 * Lo que depende de una base que no se copia queda como valor fijo: la relación, como texto con los títulos; los rollups
 * sobre ella y las fórmulas que la citan, con su último resultado. Las demás fórmulas siguen vivas. Cambia `base`.
 */
async function flattenExternal(base: Base, ids: Ids, dbs: DatabaseService): Promise<string[]> {
  const external = base.props.filter((p) => p.type === "relation" && !ids.has(String(p.config.targetDatabaseId)));
  if (external.length === 0) return [];
  const isFixed = (p: Property) => external.some((r) => p === r || (p.type === "rollup" ? p.config.relationPropertyId === r.id : p.type === "formula" && referencedNames(String(p.config.expression)).includes(r.name)));
  const fixed = base.props.filter(isFixed);
  for (const p of fixed) {
    if (p.type === "relation") {
      const titles = new Map((await dbs.listRowTitles(String(p.config.targetDatabaseId))).map((r) => [r.pageId, r.title]));
      for (const r of base.rows) r.values[p.id] = ((r.values[p.id] ?? []) as string[]).map((id) => titles.get(id)?.trim()).filter(Boolean).join(", ") || null;
    }
    for (const r of base.rows) if (isErrorValue(r.values[p.id])) r.values[p.id] = null;
    const kinds = new Set(base.rows.map((r) => r.values[p.id] ?? null).filter((v) => v !== null).map((v) => typeof v));
    const type = (kinds.size === 1 ? FIXED_TYPES[[...kinds][0]!] : undefined) ?? "text";
    if (type === "text") for (const r of base.rows) {
      const v = r.values[p.id] ?? null;
      if (v !== null) r.values[p.id] = typeof v === "object" && "start" in v ? v.start : String(v);
    }
    p.type = type;
  }
  for (const p of fixed) p.config = {};
  return fixed.map((p) => p.name);
}

/** Copia los archivos que falten en el destino (los apunta en `added`) y reúne sus notas. */
async function copyAssets(texts: string[], source: { store: SqlStore; assets: AssetStore }, target: AssetStore, added: string[], clock: Clock): Promise<{ missing: string[]; notes: AssetNote[][] }> {
  const refs = new Set<string>(), declared = new Set<string>();
  for (const text of texts) {
    assetRefsIn(text, refs);
    for (const m of text.matchAll(/(?:asset:|"hash":")([0-9a-f]{64})/g)) declared.add(m[1]!);
  }
  const from = new AssetNotesService(source.store, clock);
  const missing: string[] = [], notes: AssetNote[][] = [];
  for (const hash of refs) {
    if (!(await target.has(hash))) {
      const data = await source.assets.get(hash);
      if (!data) { if (declared.has(hash)) missing.push(hash); continue; } // un SHA-256 escrito en un texto no es un adjunto
      await target.put(data);
      added.push(hash);
    }
    const list = await from.list(hash);
    if (list.length) notes.push(list);
  }
  return { missing, notes };
}

/** Escribe la copia dentro de una transacción: primero las páginas (cada madre antes que sus hijas) y después las bases que las citan. */
async function writePlan(tx: SqlExecutor, plan: Plan, notes: AssetNote[][], target: { store: SqlStore; pageId: string }, clock: Clock): Promise<void> {
  const { ids, pages, bases } = plan;
  const repo = new PagesRepo(target.store, clock), docs = new DocStore(target.store, clock), index = new SearchIndex(target.store, clock);
  const now = clock.now();
  let last = (await tx.query<{ position: string }>("SELECT position FROM pages WHERE parent_id = ? ORDER BY position DESC LIMIT 1", [target.pageId]))[0]?.position ?? null;

  const pending = new Set(pages.keys());
  const writePage = async (id: string): Promise<void> => {
    if (!pending.delete(id)) return;
    const { page, doc, blocks } = pages.get(id)!;
    const parent = page.parentId !== null && pages.has(page.parentId) ? page.parentId : null;
    if (parent) await writePage(parent);
    const copyId = ids.get(id)!;
    await repo.insertCopyIn(tx, { ...page, id: copyId, parentId: parent ? ids.get(parent)! : target.pageId, position: parent ? page.position : (last = positionBetween(last, null)) });
    if (blocks.length) {
      // Se copia el documento y no sus bloques: conserva comentarios y formato que el modelo canónico no recoge.
      for (const b of flat(blocks) as Block[]) { const patch = relinked(b, ids); if (patch) setBlockProps(doc.getXmlFragment("doc"), b.id, patch); }
      const saved = await docs.appendUpdateIn(tx, copyId, Y.encodeStateAsUpdate(doc));
      if (!saved.ok) throw new Error(saved.error.message);
      await indexPageTasksIn(tx, now, copyId, blocks);
      await indexPageLinksIn(tx, copyId, blocks);
    }
    await index.upsertIn(tx, copyId, page.title, await searchBodyIn(tx, blocks));
  };
  for (const id of pages.keys()) await writePage(id);

  // Inserción directa: los servicios generan sus propios ids y relecturas por fila, y rechazan vistas que citan propiedades ya borradas.
  for (const { info, name, props, views, rows, times } of bases) {
    const dbId = ids.get(info.id)!;
    const pageId = (info.pageId && ids.get(info.pageId)) || null;
    await tx.exec("INSERT INTO databases(id, name, page_id, host_page_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [dbId, name, pageId, pageId ? null : ((info.hostPageId && ids.get(info.hostPageId)) || target.pageId), now, now]);
    for (const p of props) await tx.exec("INSERT INTO properties(id, database_id, name, type, position, config) VALUES (?, ?, ?, ?, ?, ?)", [ids.get(p.id)!, dbId, p.name, p.type, p.position, JSON.stringify(remap(p.config, ids))]);
    for (const v of views) await tx.exec("INSERT INTO views(id, database_id, name, type, position, config) VALUES (?, ?, ?, ?, ?, ?)", [ids.get(v.id)!, dbId, v.name, v.type, v.position, JSON.stringify(remap(v.config, ids))]);
    for (const r of rows) {
      const rowId = ids.get(r.pageId)!, time = times.get(r.pageId);
      await tx.exec("INSERT INTO db_rows(database_id, page_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", [dbId, rowId, r.position, time?.created_at ?? now, time?.updated_at ?? now]);
      for (const p of props) {
        const value = r.values[p.id] ?? null, propId = ids.get(p.id)!;
        if (value === null) continue;
        if (p.type === "relation") {
          for (const to of value as string[]) if (ids.has(to)) await tx.exec("INSERT INTO relation_links(property_id, from_page_id, to_page_id) VALUES (?, ?, ?)", [propId, rowId, ids.get(to)!]);
        } else if (!COMPUTED_TYPES.has(p.type)) await tx.exec("INSERT INTO cell_values(database_id, page_id, property_id, value) VALUES (?, ?, ?, ?)", [dbId, rowId, propId, JSON.stringify(value)]);
      }
    }
  }

  const to = new AssetNotesService(tx, clock);
  for (const list of notes) if ((await to.list(list[0]!.hash)).length === 0) for (const n of list) await to.add(n); // pegar dos veces no las repite
}

/**
 * Prepara bloques copiados en un espacio para insertarlos en una página de OTRO: copia los adjuntos y duplica, una vez cada
 * una, las bases de datos que usan (también las de los documentos de sus filas). El origen solo se lee. Si algo falla, en el
 * destino no queda nada. Las menciones a páginas conservan su id. No inserta los bloques: eso lo hace el editor.
 */
export async function importBlocks<B extends ImportableBlock>(input: {
  blocks: B[];
  source: { store: SqlStore; assets: AssetStore };
  target: { store: SqlStore; assets: AssetStore; pageId: string };
  clock: Clock;
}): Promise<Result<ImportedBlocks<B>>> {
  const { blocks, source, target, clock } = input;
  const added: string[] = [];
  try {
    const host = await new PagesRepo(target.store, clock).get(target.pageId);
    if (!host.ok) return host;
    if (host.value.deletedAt !== null) return err(appError("NOT_FOUND", "La página no existe o está en la papelera", { id: target.pageId }));

    const plan = await readSource(blocks, source.store, clock);
    const sourceDbs = new DatabaseService(source.store, clock);
    const flattenedProperties: string[] = [];
    for (const base of plan.bases) flattenedProperties.push(...(await flattenExternal(base, plan.ids, sourceDbs)));

    const texts = [blocks, ...[...plan.pages.values()].map((p) => [p.blocks, p.page.cover]), ...plan.bases.map((b) => b.rows.map((r) => r.values))].map((v) => JSON.stringify(v));
    const { missing: missingAssets, notes } = await copyAssets(texts, source, target.assets, added, clock);
    await target.store.transaction((tx) => writePlan(tx, plan, notes, target, clock));

    // Índice derivado de la agenda, como tras editar una base; si falla, se rehace con la siguiente edición.
    const tasks = new TaskService(target.store, clock, { async setSchedule() {}, async setDone() {} }, () => "");
    const targetDbs = new DatabaseService(target.store, clock);
    for (const { info } of plan.bases) await tasks.indexDatabase(targetDbs, plan.ids.get(info.id)!).catch(() => {});
    return ok({ blocks: relinkAll(blocks, plan.ids), copiedDatabases: plan.bases.length, missingDatabases: [...plan.missing], missingAssets, flattenedProperties });
  } catch (e) {
    for (const hash of added) await target.assets.delete(hash).catch(() => {});
    return err(appError("STORAGE", "No se pudo importar; no se guardó nada", { cause: e instanceof Error ? e.message : String(e) }));
  }
}
