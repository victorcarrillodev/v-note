import { FALLBACK_COLORS, buildDataset, buildScene, makeFormatter, parseSpec, sceneToSvg, type Cell, type ChartSpec } from "@vnote/modules/charts";

const cell = (c: Cell): string => (c === null ? "" : String(c));
const mdCell = (c: Cell) => cell(c).replace(/\|/g, "\\|").replace(/\n/g, " ");

/** Una gráfica en Markdown: su título y la tabla de datos (RF-7.4). `null` si el bloque no se puede leer. */
export function chartMarkdown(data: string): string[] | null {
  const r = parseSpec(data);
  if (r.kind !== "ok") return null;
  const { table, style, type } = r.spec;
  return [
    `> Gráfica (${type})${style.title ? `: ${style.title}` : ""}`, "",
    `| ${table.columns.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`, `| ${table.columns.map(() => "---").join(" | ")} |`,
    ...table.rows.map((row) => `| ${row.map(mdCell).join(" | ")} |`),
  ];
}

/** Una gráfica en HTML: imagen SVG autónoma y su tabla de datos como alternativa (RF-7.4, RF-8.2). */
export function chartHtml(data: string, esc: (s: string) => string): string | null {
  const r = parseSpec(data);
  if (r.kind !== "ok") return null;
  const spec: ChartSpec = r.spec;
  const scene = buildScene(spec, buildDataset(spec), 640, makeFormatter("es"));
  const svg = scene.needs ? "" : sceneToSvg(scene, FALLBACK_COLORS, { background: "#FFFFFF", title: spec.style.title || "Gráfica", desc: spec.alt ?? "" });
  const { table } = spec;
  const rows = table.rows.map((row) => `<tr>${row.map((c) => `<td>${esc(cell(c))}</td>`).join("")}</tr>`).join("");
  return `<figure class="diagram chart">${svg}<table><thead><tr>${table.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></figure>`;
}
