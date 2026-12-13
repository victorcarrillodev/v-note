// T-066 (RF-7.4): la exportación de la página incluye cada gráfica como imagen y como tabla de datos.
import { describe, it, expect } from "vitest";
import { sampleSpec, serializeSpec } from "@vnote/modules/charts";
import { chartHtml, chartMarkdown } from "./chartExport";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
describe("exportación de gráficas", () => {
  it("Markdown: encabezado y tabla de datos con las barras escapadas", () => {
    const s = { ...sampleSpec("pie"), table: { columns: ["a|b", "v"], rows: [["x|y", 1]] }, mapping: { x: 0, y: [1] } };
    expect(chartMarkdown(serializeSpec(s))).toEqual(["> Gráfica (pie)", "", "| a\\|b | v |", "| --- | --- |", "| x\\|y | 1 |"]);
    expect(chartMarkdown("{no")).toBeNull();
  });
  it("HTML: imagen SVG autónoma + tabla; sin datos suficientes solo la tabla", () => {
    const html = chartHtml(serializeSpec(sampleSpec("column")), esc)!;
    expect(html).toMatch(/^<figure class="diagram chart"><svg /);
    expect(html).toContain("<table>");
    expect(html).not.toMatch(/var\(/);
    const empty = chartHtml(serializeSpec({ ...sampleSpec("column"), table: { columns: ["a"], rows: [] } }), esc)!;
    expect(empty).not.toContain("<svg");
    expect(chartHtml(JSON.stringify({ v: 3 }), esc)).toBeNull();
  });
});
