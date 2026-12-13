// T-074 (RF-10.1, RF-10.2, RF-10.4): las gráficas viajan con la página, se respaldan con los mismos bytes y se restauran sin pérdida.
import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore, migrate, migrations, toYjs, PageService, SearchIndex } from "@vnote/modules/content";
import type { Block, SqlStore } from "@vnote/modules/content";
import { sampleSpec, serializeSpec } from "@vnote/modules/charts";
import { restoreFromFiles } from "../application/restore";
import { serializeWorkspace } from "./serialize";

const must = <T,>(r: { ok: boolean; value?: T; error?: { message: string } }): T => { if (!r.ok) throw new Error(r.error?.message); return r.value as T; };
const dec = new TextDecoder();
const newStore = async () => { const d = await createNodeSqliteStore(":memory:"); await migrate(d, migrations); return d; };
const ser = async (store: SqlStore) => (await serializeWorkspace({ store, assets: new MemoryAssetStore() }, { id: "w1", name: "Espacio" })).files;
const blk = (id: string, data: string): Block => ({ id, type: "chart", props: { data }, content: undefined, children: [] });

const FUTURE = JSON.stringify({ v: 7, type: "sankey", flows: [{ from: "a", to: "b", n: 3 }] });
async function workspace() {
  const store = await newStore();
  const pages = new PageService(store, new FakeClock(1_000));
  const p = must(await pages.create({ title: "Nota con gráficas" }));
  const spec = sampleSpec("radar");
  const titled = serializeSpec({ ...spec, style: { ...spec.style, title: "Perfil de habilidades" } });
  const d = new Y.Doc();
  toYjs([blk("c1", titled), blk("c2", serializeSpec(sampleSpec("candlestick"))), blk("c3", FUTURE)], d.getXmlFragment("doc"));
  must(await pages.saveUpdate(p.id, Y.encodeStateAsUpdate(d)));
  return { store };
}

describe("gráficas en el respaldo", () => {
  it("el título y los datos de la gráfica se encuentran al buscar", async () => {
    const { store } = await workspace();
    const idx = new SearchIndex(store, new FakeClock(1_000));
    for (const q of ["habilidades", "Lógica", "Apertura"]) expect((await idx.search({ query: q })).length, q).toBe(1);
  });
  it("viajan dentro de la página, se restauran idénticas y el respaldo es determinista (mismo contenido, mismos bytes)", async () => {
    const { store } = await workspace();
    const files = await ser(store);
    const again = await ser(store);
    for (const [k, v] of files) expect(dec.decode(again.get(k)!), k).toBe(dec.decode(v));
    const page = JSON.parse(dec.decode([...files.entries()].find(([k]) => k.startsWith("data/"))![1]));
    expect(page.blocks.map((b: Block) => b.type)).toEqual(["chart", "chart", "chart"]);
    const dst = await newStore();
    expect((await restoreFromFiles(files, { store: dst, assets: new MemoryAssetStore() })).ok).toBe(true);
    const restored = await ser(dst);
    expect([...restored.keys()].sort()).toEqual([...files.keys()].sort());
    for (const [k, v] of files) expect(dec.decode(restored.get(k)!), k).toBe(dec.decode(v));
  });
  it("una gráfica de versión futura se conserva intacta, byte por byte (RF-10.4)", async () => {
    const { store } = await workspace();
    const dst = await newStore();
    await restoreFromFiles(await ser(store), { store: dst, assets: new MemoryAssetStore() });
    const page = JSON.parse(dec.decode([...(await ser(dst)).entries()].find(([k]) => k.startsWith("data/"))![1]));
    expect(page.blocks[2].props.data).toBe(FUTURE);
  });
  it("el Markdown legible incluye título y tabla de datos (RF-7.4)", async () => {
    const { store } = await workspace();
    const md = dec.decode([...(await ser(store)).entries()].find(([k]) => k.startsWith("pages/"))![1]);
    expect(md).toContain("Perfil de habilidades");
    expect(md).toContain("| Categoría | Serie 1 | Serie 2 |");
    expect(md).toContain("| Lógica | 8 | 6 |");
    expect(md).toContain("Gráfica (no se pudo leer)");
  });
});
