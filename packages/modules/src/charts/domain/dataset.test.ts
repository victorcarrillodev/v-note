import { describe, expect, it } from "vitest";
import { buildDataset } from "./dataset";
import { newSpec, type ChartSpec, type Table } from "./spec";

const spec = (type: ChartSpec["type"], table: Table, mapping: ChartSpec["mapping"]): ChartSpec => ({ ...newSpec(type, table), mapping });

describe("buildDataset (T-009, T-012)", () => {
  it("cuenta como omitidos los vacíos y los no numéricos", () => {
    const ds = buildDataset(spec("column", { columns: ["c", "v"], rows: [["a", 1], ["b", ""], ["c", "x"], ["d", 4]] }, { x: 0, y: [1] }));
    expect(ds.series[0]!.values).toEqual([1, null, null, 4]);
    expect(ds.omitted).toBe(2);
    expect(ds.warnings).toContainEqual({ code: "omitted", n: 2 });
  });
  it("pastel omite negativos con aviso (CL-2)", () => {
    const ds = buildDataset(spec("pie", { columns: ["c", "v"], rows: [["a", 5], ["b", -2]] }, { x: 0, y: [1] }));
    expect(ds.series[0]!.values).toEqual([5, null]);
    expect(ds.warnings).toContainEqual({ code: "negativeOmitted", n: 1 });
  });
  it("una serie por valor distinto de la columna de agrupación", () => {
    const ds = buildDataset(spec("grouped", { columns: ["c", "v", "g"], rows: [["a", 1, "x"], ["a", 2, "y"], ["b", 3, "x"], ["b", 4, "x"]] }, { x: 0, y: [1], group: 2 }));
    expect(ds.categories).toEqual(["a", "b"]);
    expect(ds.series.map((s) => [s.name, s.values])).toEqual([["x", [1, 7]], ["y", [2, null]]]);
  });
  it("dispersión: puntos con tamaño y descarta filas sin número", () => {
    const ds = buildDataset(spec("bubble", { columns: ["x", "y", "r"], rows: [[1, 2, 3], [2, null, 1], [3, 4, 5]] }, { x: 0, y: [1], size: 2 }));
    expect(ds.points.map((p) => [p.x, p.y, p.r])).toEqual([[1, 2, 3], [3, 4, 5]]);
    expect(ds.omitted).toBe(1);
  });
  it("eje mixto de fechas y texto se avisa (CL-5)", () => {
    const ds = buildDataset(spec("line", { columns: ["c", "v"], rows: [["2024-01-01", 1], ["texto", 2]] }, { x: 0, y: [1] }));
    expect(ds.warnings).toContainEqual({ code: "mixedAxis" });
  });
  it("más de 30 series se recortan con aviso y más de 8 repiten paleta (CL-4)", () => {
    const cols = Array.from({ length: 35 }, (_, i) => `s${i}`);
    const ds = buildDataset(spec("line", { columns: ["c", ...cols], rows: [["a", ...cols.map(() => 1)]] }, { x: 0, y: cols.map((_, i) => i + 1) }));
    expect(ds.series).toHaveLength(30);
    expect(ds.warnings).toContainEqual({ code: "seriesLimit", n: 5 });
    expect(ds.warnings).toContainEqual({ code: "paletteRepeat" });
    expect(ds.series[9]!.variant).toBe(1);
  });
  it("más de 5 000 puntos se muestrean y se avisa (RF-9.2)", () => {
    const rows = Array.from({ length: 12000 }, (_, i) => [`c${i}`, Math.sin(i / 50)]);
    const ds = buildDataset(spec("line", { columns: ["c", "v"], rows }, { x: 0, y: [1] }));
    expect(ds.sampled).toBe(true);
    expect(ds.categories.length).toBeLessThanOrEqual(5000);
    expect(ds.warnings.find((w) => w.code === "sampled")).toMatchObject({ from: 12000 });
    const pts = buildDataset(spec("scatter", { columns: ["x", "y"], rows: rows.map((r, i) => [i, r[1] as number]) }, { x: 0, y: [1] }));
    expect(pts.sampled).toBe(true);
    expect(pts.points.length).toBeLessThanOrEqual(5000);
  });
  it("tabla vacía y una sola fila no fallan", () => {
    expect(buildDataset(spec("column", { columns: ["a", "b"], rows: [] }, { x: 0, y: [1] })).series[0]!.values).toEqual([]);
    expect(buildDataset(spec("column", { columns: ["a", "b"], rows: [["a", 1]] }, { x: 0, y: [1] })).categories).toEqual(["a"]);
  });
});
