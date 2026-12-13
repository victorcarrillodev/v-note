import { describe, expect, it } from "vitest";
import { resolveSource, withResolved } from "./resolveSource";
import { fakeChartSource, fakeRows } from "./testSupport/fakes";
import { newSpec } from "../domain/spec";

const src = { databaseId: "d1", x: "t", y: "m", fn: "sum" as const };

describe("resolveSource (T-058..T-061)", () => {
  it("agrega las filas de la base", async () => {
    const { source } = fakeChartSource();
    const r = await resolveSource(src, source);
    expect(r).toEqual({ ok: true, table: { columns: ["Tipo", "Monto"], rows: [["A", 40], ["B", 5]] } });
  });
  it("aplica el filtro con las mismas reglas que las vistas (RF-4.4)", async () => {
    const { source } = fakeChartSource();
    const filter = { type: "condition" as const, property: "m", op: "gt", value: 8 };
    const r = await resolveSource({ ...src, filter }, source);
    expect(r.ok && r.table.rows).toEqual([["A", 40]]);
  });
  it("agrupa en una serie por valor (RF-4.3)", async () => {
    const { source } = fakeChartSource();
    const r = await resolveSource({ ...src, x: "f", group: "t" }, source);
    expect(r.ok && r.table.columns).toEqual(["Fecha", "A", "B"]);
  });
  it("base o columna eliminada se informa sin lanzar (RF-4.6)", async () => {
    const f = fakeChartSource();
    expect(await resolveSource({ ...src, y: "borrada" }, f.source)).toEqual({ ok: false, reason: "NO_COLUMN" });
    expect(await resolveSource({ ...src, filter: { type: "condition", property: "borrada", op: "eq", value: 1 } }, f.source)).toEqual({ ok: false, reason: "NO_COLUMN" });
    f.state.exists = false;
    expect(await resolveSource(src, f.source)).toEqual({ ok: false, reason: "NO_DATABASE" });
  });
  it("recalcula cuando cambian las filas (RF-4.5) y el mapeo sigue las columnas", async () => {
    const f = fakeChartSource();
    const first = await resolveSource(src, f.source);
    f.state.rows = [...fakeRows(), { pageId: "r4", title: "Cuatro", position: "d", values: { t: "B", m: 100, f: null } } as never];
    const second = await resolveSource(src, f.source);
    expect(first.ok && second.ok && second.table.rows[1]![1]).toBe(105);
    const spec = withResolved({ ...newSpec("column"), source: src }, second.ok ? second.table : { columns: [], rows: [] });
    expect(spec.mapping).toEqual({ x: 0, y: [1] });
  });
});
