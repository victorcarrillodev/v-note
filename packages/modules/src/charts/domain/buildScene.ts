import { CHART_INFO } from "./chartTypes";
import type { Dataset } from "./dataset";
import { textW } from "./axes";
import type { Formatter } from "./format";
import { column, bar, grouped, stacked, stacked100 } from "./layout/bars";
import { area, line, spline, step, stackedArea } from "./layout/lines";
import { categoryColors, donut, pie, semicircle } from "./layout/circular";
import { radar } from "./layout/radar";
import { bubble, scatter } from "./layout/scatter";
import { heatmap, sunburst, treemap } from "./layout/matrix";
import { funnel, gauge, waterfall } from "./layout/flow";
import { boxplot, candlestick, combo, histogram, pareto } from "./layout/stats";
import type { Box, Layout, Scene, Shape } from "./scene";
import type { ChartSpec, ChartType } from "./spec";

export const LAYOUTS: Record<ChartType, Layout> = {
  column, bar, grouped, stacked, stacked100, line, spline, step, area, stackedArea, pie, donut, semicircle, radar, scatter, bubble,
  heatmap, treemap, sunburst, funnel, waterfall, gauge, histogram, boxplot, candlestick, pareto, combo,
};

/** Tipos cuya leyenda lista categorías (colores por categoría) en vez de series. */
export const CATEGORY_COLORED: ReadonlySet<ChartType> = new Set(["pie", "donut", "semicircle", "funnel", "treemap", "sunburst"]);
const NO_LEGEND: ReadonlySet<ChartType> = new Set(["candlestick", "heatmap", "waterfall", "gauge", "histogram", "boxplot", "pareto"]);

export type LegendItem = { index: number; name: string; color: string; hidden: boolean };
export function legendItems(spec: ChartSpec, ds: Dataset, hidden: ReadonlySet<number>): LegendItem[] {
  if (spec.style.legend === "none" || NO_LEGEND.has(spec.type)) return [];
  if (CATEGORY_COLORED.has(spec.type)) return categoryColors({ ds, style: spec.style }).map((c, i) => ({ index: i, name: ds.categories[i] ?? "", color: c.color, hidden: hidden.has(i) }));
  const items = ds.series.map((s) => ({ index: s.index, name: s.name, color: s.color, hidden: hidden.has(s.index) }));
  return items.length > 1 || spec.type === "scatter" || spec.type === "bubble" ? items.filter((i) => i.name !== "") : [];
}

const ITEM_H = 20;

function placeLegend(items: LegendItem[], pos: ChartSpec["style"]["legend"], box: Box): { shapes: Shape[]; rest: Box } {
  if (!items.length) return { shapes: [], rest: box };
  const w = (i: LegendItem) => 22 + textW(i.name.length > 24 ? `${i.name.slice(0, 23)}…` : i.name) + 12;
  const shapes: Shape[] = [];
  const mk = (i: LegendItem, x: number, y: number): Shape => ({ k: "legend", x, y, index: i.index, name: i.name.length > 24 ? `${i.name.slice(0, 23)}…` : i.name, color: i.color, hidden: i.hidden });
  if (pos === "left" || pos === "right") {
    const lw = Math.min(box.w / 3, Math.max(...items.map(w)));
    const x = pos === "left" ? box.x : box.x + box.w - lw;
    items.forEach((it, k) => shapes.push(mk(it, x, box.y + 4 + k * ITEM_H)));
    return { shapes, rest: { x: pos === "left" ? box.x + lw + 6 : box.x, y: box.y, w: box.w - lw - 6, h: box.h } };
  }
  const rows: LegendItem[][] = [[]];
  let used = 0;
  for (const it of items) { if (used + w(it) > box.w && rows[rows.length - 1]!.length) { rows.push([]); used = 0; } rows[rows.length - 1]!.push(it); used += w(it); }
  const lh = rows.length * ITEM_H + 4;
  const y0 = pos === "top" ? box.y : box.y + box.h - lh;
  rows.forEach((row, r) => { const total = row.reduce((a, it) => a + w(it), 0); let x = box.x + (box.w - total) / 2; for (const it of row) { shapes.push(mk(it, x, y0 + 2 + r * ITEM_H)); x += w(it); } });
  return { shapes, rest: { x: box.x, y: pos === "top" ? box.y + lh : box.y, w: box.w, h: box.h - lh } };
}

/** Escena completa: título, leyenda y el layout del tipo dentro de la caja restante. Es la misma para el lienzo y la exportación. */
export function buildScene(spec: ChartSpec, ds: Dataset, w: number, fmt: Formatter, hidden: ReadonlySet<number> = new Set()): Scene {
  const h = spec.style.height;
  const shapes: Shape[] = [];
  let box: Box = { x: 0, y: 0, w, h };
  if (spec.style.title) { shapes.push({ k: "text", x: w / 2, y: 20, text: spec.style.title, anchor: "middle", role: "title" }); box = { ...box, y: 30, h: box.h - 30 }; }
  if (spec.style.subtitle) { shapes.push({ k: "text", x: w / 2, y: box.y + 10, text: spec.style.subtitle, anchor: "middle", role: "subtitle" }); box = { ...box, y: box.y + 18, h: box.h - 18 }; }
  const needs = CHART_INFO[spec.type].needs(ds, spec);
  if (needs) return { w, h, shapes, warnings: ds.warnings, needs };
  const leg = placeLegend(legendItems(spec, ds, hidden), spec.style.legend, { x: 0, y: box.y, w, h: box.h });
  shapes.push(...leg.shapes);
  const series = CATEGORY_COLORED.has(spec.type) ? ds.series : ds.series.filter((s) => !hidden.has(s.index));
  const inner = { x: leg.rest.x, y: leg.rest.y, w: Math.max(40, leg.rest.w), h: Math.max(40, leg.rest.h) };
  shapes.push(...LAYOUTS[spec.type]({ ds, series, style: spec.style, box: inner, fmt, hidden, type: spec.type }));
  return { w, h, shapes, warnings: ds.warnings, needs: null };
}
