import { describe, expect, it } from "vitest";
import { describeChart, type DescribeText } from "./describe";
import { makeFormatter } from "./format";
import { buildDataset } from "./dataset";
import { changeType, toOwnData, withTable } from "./updateSpec";
import { newSpec, type ChartSpec } from "./spec";
import { previewCsv, tableFromPreview } from "../application/importCsv";

const tx: DescribeText = { type: "Gráfica de columnas", seriesWord: (n) => (n === 1 ? "serie" : "series"), range: (a, b) => `Valores de ${a} a ${b}`, noData: "Sin datos", untitled: "Sin título" };

describe("formato (T-017)", () => {
  it("números y fechas según idioma", () => {
    expect(makeFormatter("es-MX").num(1234.5)).toBe("1,234.5");
    expect(makeFormatter("en").num(1234.5)).toBe("1,234.5");
    expect(makeFormatter("en").compact(25000)).toMatch(/25K/);
    expect(makeFormatter("es-MX").date(new Date(Date.UTC(2024, 0, 15)))).toMatch(/2024/);
  });
});

describe("texto alternativo (T-013)", () => {
  const f = makeFormatter("es-MX");
  it("describe tipo, título, series y rangos", () => {
    const spec = { ...newSpec("column"), style: { ...newSpec("column").style, title: "Ventas" } } as ChartSpec;
    const t = describeChart(spec, buildDataset(spec), f, tx);
    expect(t).toContain("Gráfica de columnas. Ventas. 2 series (Serie 1, Serie 2)");
    expect(t).toContain("Valores de 20 a 65");
  });
  it("sin datos y sin título; el texto manual gana (RF-8.5)", () => {
    const empty = { ...newSpec("column"), table: { columns: ["a", "b"], rows: [] } } as ChartSpec;
    expect(describeChart(empty, buildDataset(empty), f, tx)).toBe("Gráfica de columnas. Sin título. Sin datos");
    const manual = { ...newSpec("column"), alt: "  Mi texto  " } as ChartSpec;
    expect(describeChart(manual, buildDataset(manual), f, tx)).toBe("Mi texto");
  });
});

describe("cambiar tipo y tabla (T-010)", () => {
  it("conserva datos y mapeo; los canales sin uso no se borran", () => {
    const a = { ...newSpec("column"), mapping: { x: 0, y: [1, 2], group: 0 } };
    const b = changeType(a, "pie");
    expect(b.table).toBe(a.table);
    expect(b.mapping).toEqual(a.mapping);
    expect(changeType(b, "column").mapping).toEqual(a.mapping);
  });
  it("burbujas toman la segunda columna como tamaño; velas piden 4 columnas", () => {
    const b = changeType(newSpec("column"), "bubble");
    expect(b.mapping).toMatchObject({ y: [1], size: 2 });
    const t = { columns: ["d", "o", "h", "l", "c"], rows: [] };
    expect(changeType({ ...newSpec("column", t), mapping: { x: 0, y: [1] } }, "candlestick").mapping.y).toEqual([1, 2, 3, 4]);
  });
  it("withTable recorta el mapeo y rechaza límites", () => {
    const a = newSpec("column");
    const c = withTable(a, { columns: ["x", "y"], rows: [["a", 1]] })!;
    expect(c.mapping.y).toEqual([1]);
    expect(withTable(a, { columns: ["x"], rows: Array.from({ length: 5001 }, () => ["a"]) })).toBeNull();
  });
  it("convertir en datos propios rompe el enlace y conserva la instantánea (RF-4.7)", () => {
    const linked = { ...newSpec("bar"), source: { databaseId: "d", x: "p", y: "count", fn: "count" as const } };
    const own = toOwnData(linked);
    expect(own.source).toBeUndefined();
    expect(own.table).toBe(linked.table);
  });
});

describe("importar CSV (T-016)", () => {
  it("detecta separador y encabezado; carga al confirmar", () => {
    const p = previewCsv("Mes;Ventas\nEne;10\nFeb;20");
    expect(p).toMatchObject({ ok: true, delimiter: ";", header: true });
    if (p.ok) { expect(tableFromPreview(p)).toEqual({ columns: ["Mes", "Ventas"], rows: [["Ene", 10], ["Feb", 20]] }); expect(tableFromPreview(p, false).rows).toHaveLength(3); }
  });
  it("vacío, ilegible o demasiado grande se rechazan con motivo", () => {
    expect(previewCsv("")).toEqual({ ok: false, reason: "EMPTY" });
    expect(previewCsv(" \n ")).toEqual({ ok: false, reason: "EMPTY" });
    expect(previewCsv("a\u0000b")).toEqual({ ok: false, reason: "UNREADABLE" });
    expect(previewCsv(Array.from({ length: 5003 }, (_, i) => `a,${i}`).join("\n"))).toEqual({ ok: false, reason: "TOO_MANY_ROWS" });
  });
});
