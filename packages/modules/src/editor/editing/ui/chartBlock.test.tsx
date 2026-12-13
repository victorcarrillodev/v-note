// T-045, T-047, T-048, T-058: la gráfica como bloque del editor, el menú «/» y la fuente de datos sobre las bases del espacio.
import { describe, it, expect } from "vitest";
import { BlockNoteEditor } from "@blocknote/core";
import { CHART_OPEN_EVENT, parseSpec } from "@vnote/modules/charts";
import { chartDataSourceContract } from "@vnote/modules/charts/contract/chartDataSource";
import { DatabaseService } from "@vnote/modules/content";
import { chartBlock, schema } from "./schema";
import { buildSlashItems } from "./slashItems";
import { createChartSource } from "./chartSource";
import { emitDatabaseChanged } from "../../databases/ui/databaseChanges";
import { makeController } from "../../session/ui/testSupport/withController";
import { blockNameKey } from "./blockLabel";

const t = (k: string) => k;
const make = () => BlockNoteEditor.create({ schema });

describe("bloque «chart» en el esquema (T-045)", () => {
  it("está registrado con un solo prop `data` y sin contenido propio", () => {
    expect(chartBlock).toBeDefined();
    const spec = (schema.blockSpecs as Record<string, { config: { type: string; content: string; propSchema: Record<string, unknown> } }>).chart!;
    expect(spec.config.content).toBe("none");
    expect(Object.keys(spec.config.propSchema)).toEqual(["data"]);
  });
  it("se inserta, duplica con datos independientes y se elimina como cualquier bloque", () => {
    const e = make();
    e.replaceBlocks(e.document, [{ type: "chart", props: { data: '{"v":1,"type":"pie"}' } } as never]);
    const first = e.document[0]!;
    expect(first.type).toBe("chart");
    e.insertBlocks([{ type: "chart", props: { data: (first.props as { data: string }).data } } as never], first, "after");
    expect(e.document.filter((b) => b.type === "chart")).toHaveLength(2);
    e.updateBlock(e.document[0]!, { props: { data: '{"v":1,"type":"bar"}' } } as never);
    expect((e.document[1]!.props as { data: string }).data).toBe('{"v":1,"type":"pie"}');
    e.removeBlocks([e.document[0]!]);
    expect(e.document.filter((b) => b.type === "chart")).toHaveLength(1);
  });
  it("tiene nombre en el menú del asa", () => { expect(blockNameKey({ type: "chart" })).toBe("editor.blockNames.chart"); });
});

describe("menú «/» (T-047)", () => {
  it("ofrece «Gráfica» y los atajos por tipo (barras, líneas, pastel, radar, dispersión)", () => {
    const e = make();
    const titles = buildSlashItems(e, t, "").map((i) => i.title);
    expect(titles).toContain("charts.slash");
    for (const ty of ["column", "line", "pie", "radar", "scatter"]) expect(titles).toContain(`charts.block: charts.types.${ty}`);
    expect(buildSlashItems(e, t, "pastel").map((i) => i.title)).toContain("charts.block: charts.types.pie");
    expect(buildSlashItems(e, t, "radar").map((i) => i.title)).toContain("charts.block: charts.types.radar");
    expect(buildSlashItems(e, t, "grafica").map((i) => i.title)).toContain("charts.slash");
  });
  it("«Gráfica» inserta un bloque nuevo (galería) y un atajo inserta ese tipo con datos de ejemplo, pidiendo abrir el panel (RF-1.2, RF-1.3)", async () => {
    const e = make();
    e.replaceBlocks(e.document, [{ type: "paragraph" } as never]);
    e.setTextCursorPosition(e.document[0]!, "start");
    const opened: string[] = [];
    const on = (ev: Event) => opened.push((ev as CustomEvent<{ id: string }>).detail.id);
    window.addEventListener(CHART_OPEN_EVENT, on);
    buildSlashItems(e, t, "").find((i) => i.title === "charts.slash")!.onItemClick();
    expect(e.document.find((b) => b.type === "chart")!.props).toMatchObject({ data: "" });
    e.replaceBlocks(e.document, [{ type: "paragraph" } as never]);
    e.setTextCursorPosition(e.document[0]!, "start");
    buildSlashItems(e, t, "").find((i) => i.title === "charts.block: charts.types.pie")!.onItemClick();
    const block = e.document.find((b) => b.type === "chart")!;
    const parsed = parseSpec((block.props as { data: string }).data);
    expect(parsed.kind === "ok" && parsed.spec.type).toBe("pie");
    expect(parsed.kind === "ok" && parsed.spec.table.rows.length).toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 10));
    window.removeEventListener(CHART_OPEN_EVENT, on);
    expect(opened).toContain(block.id);
  });
});

describe("fuente de datos de las gráficas sobre las bases del espacio (T-058)", () => {
  async function withDatabase() {
    const { controller, db, clock } = await makeController();
    const svc = new DatabaseService(db, clock);
    const d = await svc.createDatabase({ name: "Gastos" });
    if (!d.ok) throw new Error("db");
    const p = await svc.addProperty(d.value.id, { name: "Monto", type: "number" });
    if (!p.ok) throw new Error("prop");
    await svc.addRow(d.value.id, { title: "Café", values: { [p.value.id]: 5 } });
    return { controller, dbId: d.value.id, propId: p.value.id };
  }
  it("lista las bases, carga propiedades y filas y devuelve null si la base no existe", async () => {
    const { controller, dbId } = await withDatabase();
    const source = createChartSource(controller);
    expect((await source.list()).map((d) => d.id)).toContain(dbId);
    const data = await source.load(dbId);
    expect(data?.properties.map((p) => p.name)).toContain("Monto");
    expect(data?.rows.map((r) => r.title)).toEqual(["Café"]);
    expect(await source.load("no-existe")).toBeNull();
  });
  it("avisa a los suscriptores cuando cambian los datos de una base y deja de avisar al cancelar (RF-4.5)", async () => {
    const { controller } = await withDatabase();
    const source = createChartSource(controller);
    let n = 0;
    const off = source.subscribe!(() => { n++; });
    emitDatabaseChanged();
    expect(n).toBe(1);
    off();
    emitDatabaseChanged();
    expect(n).toBe(1);
  });
  it("editar una celda desde el controlador de la base emite el aviso", async () => {
    const { controller, dbId, propId } = await withDatabase();
    const source = createChartSource(controller);
    let n = 0;
    const off = source.subscribe!(() => { n++; });
    const dc = await controller.openDatabaseById(dbId);
    const row = (await source.load(dbId))!.rows[0]!;
    await dc!.setCell(row.pageId, propId, 9);
    off();
    expect(n).toBeGreaterThan(0);
    expect((await source.load(dbId))!.rows[0]!.values[propId]).toBe(9);
  });
});

// T-056: el adaptador real cumple el mismo contrato que la fuente falsa.
chartDataSourceContract(async () => {
  const { controller, db, clock } = await makeController();
  const svc = new DatabaseService(db, clock);
  const d = await svc.createDatabase({ name: "Contrato" });
  if (!d.ok) throw new Error("db");
  const p = await svc.addProperty(d.value.id, { name: "Valor", type: "number" });
  if (!p.ok) throw new Error("prop");
  await svc.addRow(d.value.id, { title: "Fila", values: { [p.value.id]: 1 } });
  const dc = await controller.openDatabaseById(d.value.id);
  const row = (await controller.chartData(d.value.id))!.rows[0]!;
  let n = 0;
  return { source: createChartSource(controller), databaseId: d.value.id, mutate: async () => { await dc!.setCell(row.pageId, p.value.id, ++n); } };
});
