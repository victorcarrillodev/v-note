// Spec 018, T-027 y T-028 (prueba primero): pegar bloques en otro espacio duplica sus bases de datos (RF-26) y copia sus adjuntos (RF-27).
import { beforeEach, describe, expect, it } from "vitest";
import * as Y from "yjs";
import { FakeClock } from "@vnote/shared";
import { AssetNotesService } from "../../assets/domain/assetNotes";
import { assetUrl } from "../../assets/domain/attach";
import { MemoryAssetStore } from "../../assets/application/memoryAssetStore";
import { DatabaseService } from "../../databases/domain/databaseService";
import type { PropertyType } from "../../databases/domain/values";
import { ViewService } from "../../databases/application/viewService";
import { updateFor } from "../../db/application/testSupport/builders";
import { createNodeSqliteStore } from "../../db/application/testSupport/nodeSqliteStore";
import { migrate } from "../../db/domain/migrate";
import { migrations } from "../../db/domain/migrations";
import type { SqlExecutor, SqlStore } from "../../db/ports/sqlStore";
import { DocStore } from "../../docs/domain/docStore";
import { PageService } from "../../pages/domain/pageService";
import { PagesRepo } from "../../pages/domain/pagesRepo";
import { commentsOf } from "../domain/comments";
import { fromYjs } from "../domain/fromYjs";
import type { Block } from "../domain/types";
import { importBlocks } from "./importBlocks";

const must = <T>(r: { ok: boolean; value?: T; error?: unknown }): T => { if (!r.ok) throw new Error(JSON.stringify(r.error)); return r.value as T; };
const bytes = (s: string) => new TextEncoder().encode(s);
const block = (id: string, type: string, props: Record<string, unknown> = {}, children: Block[] = []): Block => ({ id, type, props, content: undefined, children });
const view = (id: string, databaseId: string, viewId = ""): Block => block(id, "databaseView", { databaseId, viewId });

const clock = new FakeClock(5_000);
const space = async () => {
  const store = await createNodeSqliteStore(":memory:");
  must(await migrate(store, migrations));
  return { store, assets: new MemoryAssetStore(), dbs: new DatabaseService(store, clock), views: new ViewService(store), pages: new PagesRepo(store, clock), docs: new DocStore(store, clock) };
};
type Space = Awaited<ReturnType<typeof space>>;
let src: Space, dst: Space, pageId: string;

/** Todo lo guardado en un espacio (para comprobar que no cambió). */
const dump = async (s: Space) => {
  const tables = await s.store.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  const rows = [];
  for (const { name } of tables) rows.push([name, await s.store.query(`SELECT * FROM "${name}"`)]);
  return JSON.stringify([rows, (await s.assets.list()).sort()]);
};
const run = (blocks: Block[], over: { source?: SqlStore; target?: SqlStore } = {}) => importBlocks({
  blocks, source: { store: over.source ?? src.store, assets: src.assets }, target: { store: over.target ?? dst.store, assets: dst.assets, pageId }, clock,
});
const writeDoc = async (s: Space, id: string, blocks: Block[]) => must(await new PageService(s.store, clock).saveUpdate(id, updateFor(blocks)));
const readDoc = async (s: Space, id: string) => fromYjs((await s.docs.loadIn(s.store, id)).getXmlFragment("doc"));
const asset = async (s: Space, text: string) => (await s.assets.put(bytes(text))).hash;
const newBase = async (name: string) => must(await src.dbs.createDatabase({ name })).id;
const prop = async (db: string, name: string, type: PropertyType, config = {}) => must(await src.dbs.addProperty(db, { name, type, config })).id;
const row = async (db: string, title: string, values = {}) => must(await src.dbs.addRow(db, { title, values })).pageId;
/** Valores de cada fila de la copia por nombre de propiedad. */
const copied = async (db: string) => {
  const props = await dst.dbs.listProperties(db);
  return (await dst.dbs.getRows(db)).map((r) => ({ title: r.title, pageId: r.pageId, values: Object.fromEntries(props.filter((p) => r.values[p.id] !== undefined).map((p) => [p.name, r.values[p.id]])) as Record<string, unknown> }));
};
const typesOf = async (db: string) => Object.fromEntries((await dst.dbs.listProperties(db)).map((p) => [p.name, p.type]));
const dbOf = (b: Block | undefined) => String(b!.props.databaseId);

beforeEach(async () => {
  clock.set(5_000);
  [src, dst] = [await space(), await space()];
  pageId = must(await dst.pages.create({ title: "Destino" })).id;
});

describe("adjuntos (RF-27)", () => {
  it("copia los archivos de cualquier propiedad, también anidados, sin cambiar las referencias", async () => {
    const [a, b, c] = [await asset(src, "a"), await asset(src, "b"), await asset(src, "c")];
    const blocks = [
      block("1", "image", { url: assetUrl(a) }, [block("2", "file", { url: assetUrl(b), name: "x.pdf" })]),
      block("3", "gallery", { images: JSON.stringify([{ url: assetUrl(c) }]) }),
    ];
    const r = must(await run(blocks));
    expect(r).toEqual({ blocks, copiedDatabases: 0, missingDatabases: [], missingAssets: [], flattenedProperties: [] });
    expect((await dst.assets.list()).sort()).toEqual([a, b, c].sort());
    expect(await dst.assets.get(a)).toEqual(bytes("a"));
  });

  it("no vuelve a copiar un archivo que ya está en el destino", async () => {
    const hash = await asset(src, "igual");
    await asset(dst, "igual");
    let puts = 0;
    const put = dst.assets.put.bind(dst.assets);
    dst.assets.put = (d) => { puts++; return put(d); };
    must(await run([block("1", "image", { url: assetUrl(hash) })]));
    expect(puts).toBe(0);
  });

  it("un archivo que el origen no tiene se informa y no aborta; un hash suelto en el texto no cuenta", async () => {
    const [gone, loose, ok] = ["a".repeat(64), "b".repeat(64), await asset(src, "ok")];
    const text: Block = { ...block("3", "paragraph"), content: [{ type: "text", text: `sha256 ${loose}`, styles: {} }] };
    const r = must(await run([block("1", "image", { url: assetUrl(gone) }), block("2", "image", { url: assetUrl(ok) }), text]));
    expect(r.missingAssets).toEqual([gone]);
    expect(await dst.assets.list()).toEqual([ok]);
  });

  it("las notas del adjunto viajan una sola vez y no se mezclan con las del destino", async () => {
    const [a, b] = [await asset(src, "a"), await asset(src, "b")];
    const rect = { x: 0.1, y: 0.1, w: 0.2, h: 0.2 };
    const [from, to] = [new AssetNotesService(src.store, clock), new AssetNotesService(dst.store, clock)];
    for (const hash of [a, b]) must(await from.add({ hash, page: 2, rect, text: "del origen" }));
    must(await to.add({ hash: b, page: 1, rect, text: "del destino" }));
    const blocks = [block("1", "image", { url: assetUrl(a) }), block("2", "image", { url: assetUrl(b) })];
    must(await run(blocks));
    must(await run(blocks));
    expect(await to.list(a)).toMatchObject([{ page: 2, rect, text: "del origen" }]);
    expect((await to.list(b)).map((n) => n.text)).toEqual(["del destino"]);
  });
});

describe("bases de datos (RF-26)", () => {
  it("copia todos los tipos de propiedad, las filas en orden y sus fechas automáticas", async () => {
    const db = await newBase("Curso");
    const file = await asset(src, "adjunto");
    const options = [{ id: "o1", name: "Uno", color: "red" }, { id: "o2", name: "Dos" }];
    const input: [string, PropertyType, unknown, object?][] = [
      ["Texto", "text", "hola"], ["Número", "number", 4], ["Selección", "select", "o2", { options }], ["Varias", "multi_select", ["o1", "o2"], { options }],
      ["Fecha", "date", { start: "2026-01-02T10:00", end: "2026-01-02T11:00" }, { asTask: true }], ["Casilla", "checkbox", true], ["Enlace", "url", "https://a.mx"],
      ["Correo", "email", "a@b.mx"], ["Teléfono", "phone", "55 1234 5678"], ["Archivos", "files", [{ hash: file, name: "f.txt", size: 7 }]], ["Estado", "status", "in_progress"],
    ];
    const values: Record<string, unknown> = {};
    for (const [name, type, value, config] of input) values[await prop(db, name, type, config)] = value;
    await prop(db, "Creada", "created_time"); await prop(db, "Editada", "last_edited_time");
    must(await src.dbs.addFormula(db, { name: "Doble", expression: 'prop("Número") * 2' }));
    const first = await row(db, "Primera", values);
    clock.set(9_000);
    const second = await row(db, "Segunda");
    must(await src.dbs.placeRow(db, second, null));
    clock.set(99_000);

    const r = must(await run([view("1", db)]));
    expect(r.copiedDatabases).toBe(1);
    const copy = dbOf(r.blocks[0]);
    expect(copy).not.toBe(db);
    expect(must(await dst.dbs.getDatabase(copy))).toMatchObject({ name: "Curso", pageId: null, hostPageId: pageId });
    const rows = await copied(copy);
    expect(rows.map((x) => x.title)).toEqual(["Segunda", "Primera"]);
    expect(rows[1]!.pageId).not.toBe(first);
    expect(rows[1]!.values).toEqual({
      ...Object.fromEntries(input.map(([name, , value]) => [name, value])), Doble: 8,
      Creada: new Date(5_000).toISOString(), Editada: new Date(5_000).toISOString(),
    });
    expect((await dst.dbs.listProperties(copy)).map((p) => [p.name, p.type, p.config])).toEqual((await src.dbs.listProperties(db)).map((p) => [p.name, p.type, p.config]));
    expect(await dst.assets.has(file)).toBe(true);
    expect(await dst.store.query("SELECT title, due FROM tasks")).toEqual([{ title: "Primera", due: "2026-01-02T10:00" }]); // aparece en la agenda
    // Las filas quedan bajo la página destino con posiciones distintas: se puede seguir agregando.
    expect(new Set((await dst.pages.children(pageId)).map((p) => p.position)).size).toBe(2);
    must(await dst.dbs.addRow(copy, { title: "Nueva" }));
  });

  it("copia todas las vistas con sus propiedades reasignadas y ninguna de más", async () => {
    const db = await newBase("Vistas");
    const [n, d, s, dead] = [await prop(db, "N", "number"), await prop(db, "D", "date"), await prop(db, "S", "status"), await prop(db, "X", "text")];
    const config = {
      filter: { type: "group" as const, op: "or" as const, filters: [{ type: "condition" as const, property: n, op: "gt", value: 1 }, { type: "condition" as const, property: "title", op: "is", value: "x" }] },
      sorts: [{ property: n, direction: "desc" as const }], groupBy: s, visibleProperties: ["title", d, n], dateProperty: d, endDateProperty: d, cardSize: "large" as const,
    };
    must(await src.views.create(db, { name: "Agenda", type: "calendar", config }));
    const stale = must(await src.views.create(db, { name: "Vieja", type: "list", config: { groupBy: dead } }));
    must(await src.dbs.deleteProperty(dead)); // la vista sigue citando una propiedad borrada
    const r = must(await run([view("1", db, stale.id)]));
    const copy = dbOf(r.blocks[0]);
    const views = await dst.views.list(copy);
    const by = Object.fromEntries((await dst.dbs.listProperties(copy)).map((p) => [p.name, p.id]));
    expect(views.map((v) => [v.name, v.type])).toEqual([["Tabla", "table"], ["Agenda", "calendar"], ["Vieja", "list"]]);
    expect(views[1]!.config).toEqual({
      ...config, filter: { ...config.filter, filters: [{ ...config.filter.filters[0], property: by.N }, config.filter.filters[1]] },
      sorts: [{ property: by.N, direction: "desc" }], groupBy: by.S, visibleProperties: ["title", by.D, by.N], dateProperty: by.D, endDateProperty: by.D,
    });
    expect(r.blocks[0]!.props.viewId).toBe(views[2]!.id);
    must(await dst.views.run(dst.dbs, views[2]!.id));
  });

  it("varios bloques, gráficas y anidados que usan la misma base comparten una sola copia", async () => {
    const db = await newBase("Datos");
    const [x, y] = [await prop(db, "X", "select"), await prop(db, "Y", "number")];
    const data = JSON.stringify({ v: 1, type: "bar", table: { columns: ["A"], rows: [[db]] }, source: { databaseId: db, x, y, fn: "sum", filter: { type: "condition", property: y, op: "gt", value: 0 } } });
    const count = JSON.stringify({ v: 1, type: "bar", source: { databaseId: db, x: "title", y: "count", fn: "count" } });
    const loose = block("5", "chart", { data: "no es json" });
    const r = must(await run([view("1", db), block("2", "callout", {}, [view("3", db)]), block("4", "chart", { data }), loose, block("6", "chart", { data: count }), view("7", "")]));
    expect(r.copiedDatabases).toBe(1);
    const copy = dbOf(r.blocks[0]);
    expect(dbOf(r.blocks[1]!.children[0])).toBe(copy);
    const by = Object.fromEntries((await dst.dbs.listProperties(copy)).map((p) => [p.name, p.id]));
    expect(JSON.parse(String(r.blocks[2]!.props.data))).toEqual({
      v: 1, type: "bar", table: { columns: ["A"], rows: [[db]] }, source: { databaseId: copy, x: by.X, y: by.Y, fn: "sum", filter: { type: "condition", property: by.Y, op: "gt", value: 0 } },
    });
    expect(r.blocks[3]).toEqual(loose);
    expect(JSON.parse(String(r.blocks[4]!.props.data)).source).toEqual({ databaseId: copy, x: "title", y: "count", fn: "count" });
    expect(await dst.store.query("SELECT id FROM databases")).toHaveLength(1);
  });

  it("no copia filas en la papelera, y una base borrada o en la papelera se informa sin tocar su bloque", async () => {
    const [db, trashed] = [await newBase("Viva"), await newBase("En la papelera")];
    await row(db, "Queda");
    must(await src.pages.trash(await row(db, "Se fue")));
    must(await src.pages.trash(must(await src.dbs.getDatabase(trashed)).pageId!));
    const blocks = [view("1", "no-existe"), view("2", trashed), view("3", db)];
    const r = must(await run(blocks));
    expect(r.missingDatabases).toEqual(["no-existe", trashed]);
    expect(r.blocks.slice(0, 2)).toEqual(blocks.slice(0, 2));
    expect((await copied(dbOf(r.blocks[2]))).map((x) => x.title)).toEqual(["Queda"]);
  });
});

describe("filas como páginas", () => {
  it("copia ícono, portada, estilo y documento con sus adjuntos, comentarios y menciones", async () => {
    const db = await newBase("Fichas");
    const [cover, image] = [await asset(src, "portada"), await asset(src, "imagen")];
    const page = await row(db, "Ficha");
    must(await src.pages.setIcon(page, "📘"));
    must(await src.pages.setProps(page, { cover: assetUrl(cover), style: { spacing: { width: "wide" } }, description: "Desc", locked: true }));
    const text: Block = { ...block("t", "paragraph"), content: [{ type: "text", text: "palabra ", styles: {} }, { type: "mention", pageId: "otra", title: "Otra" }] };
    await writeDoc(src, page, [block("i", "image", { url: assetUrl(image) }), text]);
    const doc = await src.docs.loadIn(src.store, page);
    commentsOf(doc).set("c", { id: "c", quote: "", resolved: false, comments: [] });
    must(await src.docs.appendUpdate(page, Y.encodeStateAsUpdate(doc)));

    const r = must(await run([view("1", db)]));
    const [copy] = await copied(dbOf(r.blocks[0]));
    expect(must(await dst.pages.get(copy!.pageId))).toMatchObject({ title: "Ficha", icon: "📘", cover: assetUrl(cover), style: { spacing: { width: "wide" } }, description: "Desc", locked: true, parentId: pageId });
    expect(await readDoc(dst, copy!.pageId)).toEqual(await readDoc(src, page));
    expect(commentsOf(await dst.docs.loadIn(dst.store, copy!.pageId)).has("c")).toBe(true);
    expect((await dst.assets.list()).sort()).toEqual([cover, image].sort());
    expect(await dst.store.query("SELECT to_page_id FROM links")).toEqual([{ to_page_id: "otra" }]);
    expect(await dst.store.query("SELECT page_id FROM page_text WHERE page_text MATCH 'palabra'")).toEqual([{ page_id: copy!.pageId }]);
  });

  it("sigue las bases dentro de los documentos de las filas, sin ciclos infinitos", async () => {
    const [a, b] = [await newBase("A"), await newBase("B")];
    const [inA, inB] = [await row(a, "Fila A"), await row(b, "Fila B")];
    const hosted = must(await src.dbs.createDatabase({ name: "Dentro", hostPageId: inB })).id;
    await row(hosted, "Interior");
    await writeDoc(src, inA, [block("c", "callout", {}, [view("b", b)])]);
    await writeDoc(src, inB, [view("a", a), view("h", hosted)]);
    const r = must(await run([view("1", a)]));
    expect(r.copiedDatabases).toBe(3);
    const copyA = dbOf(r.blocks[0]);
    const [rowA] = await copied(copyA);
    const copyB = dbOf((await readDoc(dst, rowA!.pageId))[0]!.children[0]);
    const [rowB] = await copied(copyB);
    const [back, inner] = await readDoc(dst, rowB!.pageId);
    expect(dbOf(back)).toBe(copyA);
    expect(must(await dst.dbs.getDatabase(dbOf(inner)))).toMatchObject({ name: "Dentro", hostPageId: rowB!.pageId });
    expect(must(await dst.pages.get((await copied(dbOf(inner)))[0]!.pageId)).parentId).toBe(rowB!.pageId);
  });

  it("una fila en dos bases se copia una vez, y una fila que es base completa conserva la suya", async () => {
    const [a, b] = [await newBase("A"), await newBase("B")];
    const shared = await row(a, "Compartida");
    must(await src.dbs.addExistingPage(b, shared));
    must(await src.dbs.addExistingPage(a, must(await src.dbs.getDatabase(b)).pageId!));
    const r = must(await run([view("1", b), view("2", a)]));
    const [copyB, copyA] = [dbOf(r.blocks[0]), dbOf(r.blocks[1])];
    const rowsA = await copied(copyA);
    expect(rowsA.map((x) => x.title)).toEqual(["Compartida", "B"]);
    expect((await copied(copyB))[0]!.pageId).toBe(rowsA[0]!.pageId);
    expect(must(await dst.dbs.getDatabase(copyB))).toMatchObject({ pageId: rowsA[1]!.pageId, hostPageId: null });
  });
});

describe("relaciones, rollups y fórmulas", () => {
  it("dentro de la misma base y entre bases copiadas siguen vivos", async () => {
    const [p, t] = [await newBase("Proyectos"), await newBase("Tareas")];
    const hours = await prop(t, "Horas", "number");
    const rel = must(await src.dbs.addRelation(p, { name: "Tareas", targetDatabaseId: t, pairedName: "Proyecto" }));
    const self = must(await src.dbs.addRelation(p, { name: "Sigue a", targetDatabaseId: p, pairedName: "Seguido por" }));
    must(await src.dbs.addRollup(p, { name: "Total", relationPropertyId: rel.property.id, targetPropertyId: hours, fn: "sum" }));
    must(await src.dbs.addFormula(p, { name: "Doble", expression: 'prop("Total") * 2' }));
    const [p1, p2] = [await row(p, "P1"), await row(p, "P2")];
    const [t1, t2] = [await row(t, "T1", { [hours]: 3 }), await row(t, "T2", { [hours]: 4 })];
    for (const x of [t2, t1]) must(await src.dbs.linkRows(rel.property.id, p1, x));
    must(await src.dbs.linkRows(self.property.id, p1, p2));

    const r = must(await run([view("1", p), view("2", t)]));
    expect(r.flattenedProperties).toEqual([]);
    const [cp, ct] = [dbOf(r.blocks[0]), dbOf(r.blocks[1])];
    const [ps, ts] = [await copied(cp), await copied(ct)];
    expect(ps[0]!.values).toEqual({ Tareas: [ts[1]!.pageId, ts[0]!.pageId], "Sigue a": [ps[1]!.pageId], Total: 7, Doble: 14 });
    expect(ps[1]!.values).toEqual({ "Seguido por": [ps[0]!.pageId], Total: 0, Doble: 0 });
    expect(ts[0]!.values).toEqual({ Horas: 3, Proyecto: [ps[0]!.pageId] });
    // Siguen vivos: cambiar una hora o un vínculo en la copia recalcula.
    const by = Object.fromEntries((await dst.dbs.listProperties(ct)).map((x) => [x.name, x.id]));
    must(await dst.dbs.setCell(ct, ts[0]!.pageId, by.Horas!, 10));
    must(await dst.dbs.unlinkRows(by.Proyecto!, ts[1]!.pageId, ps[0]!.pageId));
    expect((await copied(cp))[0]!.values.Total).toBe(10);
  });

  it("hacia una base que no se copia: los títulos quedan como texto y lo que depende de ella como valor fijo", async () => {
    const [p, t] = [await newBase("Proyectos"), await newBase("Tareas")];
    const hours = await prop(t, "Horas", "number");
    const rel = must(await src.dbs.addRelation(p, { name: "Tareas", targetDatabaseId: t, pairedName: "Proyecto" }));
    must(await src.dbs.addRollup(p, { name: "Total", relationPropertyId: rel.property.id, targetPropertyId: hours, fn: "sum" }));
    must(await src.dbs.addFormula(p, { name: "Doble", expression: 'prop("Total") * 2' }));
    must(await src.dbs.addFormula(p, { name: "Cuántas", expression: 'prop("Tareas") + 1' }));
    must(await src.dbs.addFormula(p, { name: "Muchas", expression: 'prop("Tareas") > 1' }));
    const p1 = await row(p, "P1");
    await row(p, "P2");
    const gone = await row(t, "Borrada", { [hours]: 100 });
    for (const x of [await row(t, "T1", { [hours]: 3 }), await row(t, "T2", { [hours]: 4 }), gone]) must(await src.dbs.linkRows(rel.property.id, p1, x));
    must(await src.pages.trash(gone));

    const r = must(await run([view("1", p)]));
    expect(r.copiedDatabases).toBe(1);
    expect(r.flattenedProperties).toEqual(["Tareas", "Total", "Cuántas", "Muchas"]);
    const copy = dbOf(r.blocks[0]);
    expect(await typesOf(copy)).toEqual({ Tareas: "text", Total: "number", Doble: "formula", Cuántas: "number", Muchas: "checkbox" });
    const [r1, r2] = await copied(copy);
    expect(r1!.values).toEqual({ Tareas: "T1, T2", Total: 7, Doble: 14, Cuántas: 3, Muchas: true });
    expect(r2!.values).toEqual({ Total: 0, Doble: 0, Cuántas: 1, Muchas: false });
    expect(await dst.store.query("SELECT * FROM relation_links")).toEqual([]);
  });
});

describe("seguridad de los datos", () => {
  const seed = async () => {
    const db = await newBase("Base");
    const image = await asset(src, "imagen");
    const rel = must(await src.dbs.addRelation(db, { name: "Rel", targetDatabaseId: db, pairedName: "Inversa" }));
    const [a, b] = [await row(db, "A"), await row(db, "B")];
    must(await src.dbs.linkRows(rel.property.id, a, b));
    await writeDoc(src, a, [block("i", "image", { url: assetUrl(image) }), view("v", db)]);
    return [view("1", db)];
  };

  it("si algo falla a medias no queda nada en el destino, y los adjuntos que ya estaban se conservan", async () => {
    const blocks = await seed();
    const kept = await asset(dst, "previo");
    const before = await dump(dst);
    for (const fail of ["INSERT INTO views", "INSERT INTO relation_links", "INSERT INTO page_docs"]) {
      const broken: SqlStore = {
        ...dst.store,
        transaction: (fn) => dst.store.transaction((tx) => fn({ query: (sql, params) => tx.query(sql, params), exec: async (sql, params) => { if (sql.startsWith(fail)) throw new Error("disco lleno"); await tx.exec(sql, params); } } as SqlExecutor)),
      };
      const r = await run([...blocks, block("2", "image", { url: assetUrl(kept) })], { target: broken });
      expect(r.ok, fail).toBe(false);
      expect(await dump(dst), fail).toBe(before);
    }
  });

  it("un fallo del almacén de archivos tampoco deja restos", async () => {
    const blocks = await seed();
    const other = await asset(src, "otra");
    const before = await dump(dst);
    const get = src.assets.get.bind(src.assets);
    let calls = 0;
    src.assets.get = (h) => { if (++calls === 2) throw new Error("no se puede leer"); return get(h); };
    expect((await run([...blocks, block("2", "image", { url: assetUrl(other) })])).ok).toBe(false);
    expect(await dump(dst)).toBe(before);
  });

  it("el origen solo se lee", async () => {
    const blocks = await seed();
    const before = await dump(src);
    const readOnly: SqlStore = { ...src.store, exec: () => Promise.reject(new Error("escritura en el origen")), transaction: () => Promise.reject(new Error("transacción en el origen")) };
    must(await run(blocks, { source: readOnly }));
    expect(await dump(src)).toBe(before);
  });

  it("si la página destino no existe o está en la papelera no hace nada", async () => {
    const blocks = await seed();
    must(await dst.pages.trash(pageId));
    const before = await dump(dst);
    expect(await run(blocks)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    pageId = "no-existe";
    expect(await run(blocks)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await dump(dst)).toBe(before);
  });
});
