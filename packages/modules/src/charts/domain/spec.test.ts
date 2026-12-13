import { describe, expect, it } from "vitest";
import { LIMITS, checkLimits, newSpec, parseSpec, serializeSpec, sampleTable, type ChartSpec } from "./spec";

describe("ChartSpec (T-005, T-006)", () => {
  it("un texto vacío da una gráfica nueva con datos de ejemplo", () => {
    const r = parseSpec("");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") { expect(r.spec.type).toBe("column"); expect(r.spec.table.rows.length).toBeGreaterThan(0); expect(r.spec.mapping.y).toEqual([1, 2]); }
  });
  it("serializa y vuelve a leer sin pérdida y de forma determinista", () => {
    const spec = { ...newSpec("radar"), alt: "texto", style: { ...newSpec("radar").style, title: "T", colors: { b: "#112233", a: "#445566" }, min: 0, max: 10 } } as ChartSpec;
    const a = serializeSpec(spec), r = parseSpec(a);
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") { expect(serializeSpec(r.spec)).toBe(a); expect(r.spec.style.max).toBe(10); expect(r.spec.alt).toBe("texto"); }
    expect(a.indexOf('"a"')).toBeLessThan(a.indexOf('"b"'));
  });
  it("campos faltantes toman valores por defecto y los inválidos se descartan", () => {
    const r = parseSpec(JSON.stringify({ v: 1, type: "pie", table: sampleTable(), mapping: { x: 99, y: [1, 77] }, style: { legend: "x", height: 5, colors: { a: "rojo" } } }));
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") { expect(r.spec.mapping).toEqual({ y: [1] }); expect(r.spec.style.legend).toBe("bottom"); expect(r.spec.style.height).toBe(160); expect(r.spec.style.colors).toEqual({}); }
  });
  it("una versión desconocida, un tipo desconocido o JSON roto se conservan como desconocidos (RF-10.4)", () => {
    for (const raw of [JSON.stringify({ v: 2, type: "column" }), JSON.stringify({ v: 1, type: "sankey", table: sampleTable() }), "{no", JSON.stringify({ v: 1, type: "pie", table: 3 })])
      expect(parseSpec(raw)).toEqual({ kind: "unknown", raw });
  });
  it("la fuente ligada se conserva y las filas se rellenan al ancho de las columnas", () => {
    const spec = { ...newSpec("bar"), source: { databaseId: "d", x: "p1", y: "count", fn: "count" as const } };
    const r = parseSpec(serializeSpec(spec));
    expect(r.kind === "ok" && r.spec.source?.databaseId).toBe("d");
    const short = parseSpec(JSON.stringify({ v: 1, type: "bar", table: { columns: ["a", "b"], rows: [["x"]] } }));
    expect(short.kind === "ok" && short.spec.table.rows[0]).toEqual(["x", null]);
  });
  it("los límites: 5 000 filas, 20 000 celdas y 30 series", () => {
    const t = (rows: number, cols: number) => ({ columns: Array.from({ length: cols }, (_, i) => `c${i}`), rows: Array.from({ length: rows }, () => Array<null>(cols).fill(null)) });
    expect(checkLimits(t(5001, 1), { y: [0] })).toBe("ROWS");
    expect(checkLimits(t(4000, 6), { y: [0] })).toBe("CELLS");
    expect(checkLimits(t(10, 3), { y: Array.from({ length: LIMITS.series + 1 }, (_, i) => i) })).toBe("SERIES");
    expect(checkLimits(t(100, 3), { y: [1, 2] })).toBeNull();
  });
});
