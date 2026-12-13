import { arc as d3arc } from "d3-shape";
import { cartesian, valueExtent } from "../axes";
import { seriesColor } from "../palette";
import type { Layout, Shape } from "../scene";
import { categoryColors } from "./circular";

/** Embudo: barras centradas con ancho proporcional al valor. */
export const funnel: Layout = (ctx) => {
  const { ds, fmt, style, box, hidden } = ctx;
  const s = ds.series[0];
  if (!s) return [];
  const colors = categoryColors(ctx);
  const items = ds.categories.map((c, i) => ({ c, i, v: Math.max(0, s.values[i] ?? 0) })).filter((d) => d.v > 0 && !hidden.has(d.i));
  if (!items.length) return [];
  const max = Math.max(...items.map((d) => d.v)), gap = 4, h = (box.h - 12 - gap * (items.length - 1)) / items.length, out: Shape[] = [];
  items.forEach((d, k) => {
    const w = Math.max(4, (d.v / max) * (box.w - 24));
    const x = box.x + (box.w - w) / 2, y = box.y + 6 + k * (h + gap);
    out.push({ k: "rect", x, y, w, h, fill: colors[d.i]!.color, datum: { s: s.name, c: d.c, v: `${fmt.num(d.v)} (${fmt.num((d.v / items[0]!.v) * 100)}%)` } });
    if (style.labels || w > 70) out.push({ k: "text", x: box.x + box.w / 2, y: y + h / 2 + 4, text: `${d.c.length > 18 ? `${d.c.slice(0, 17)}…` : d.c} · ${fmt.compact(d.v)}`, anchor: "middle", role: "label", fill: "#FFFFFF" });
  });
  return out;
};

/** Cascada: cada valor suma o resta al acumulado; la última barra es el total. */
export const waterfall: Layout = (ctx) => {
  const { ds, fmt, style } = ctx;
  const s = ds.series[0];
  if (!s) return [];
  const deltas = s.values.map((v) => v ?? 0);
  const levels: [number, number][] = [];
  let acc = 0;
  for (const d of deltas) { levels.push([acc, acc + d]); acc += d; }
  const cats = [...ds.categories, "Total"];
  const extent = valueExtent(ctx, [0, ...levels.flat(), acc], { zero: true });
  const c = cartesian(ctx, cats, extent);
  const up = seriesColor(style, "up", 2).color, down = seriesColor(style, "down", 1).color, total = seriesColor(style, "total", 0).color;
  const out: Shape[] = [...c.shapes];
  const bar = (i: number, a: number, b: number, fill: string, label: string, v: number) => {
    const x = c.band(String(i)) ?? 0, y1 = c.value(Math.max(a, b)), y2 = c.value(Math.min(a, b));
    out.push({ k: "rect", x, y: y1, w: c.band.bandwidth(), h: Math.max(1, y2 - y1), fill, datum: { s: s.name, c: label, v: fmt.num(v) } });
    if (style.labels) out.push({ k: "text", x: x + c.band.bandwidth() / 2, y: y1 - 4, text: fmt.compact(v), anchor: "middle", role: "label" });
  };
  levels.forEach(([a, b], i) => bar(i, a, b, b >= a ? up : down, ds.categories[i]!, deltas[i]!));
  bar(levels.length, 0, acc, total, "Total", acc);
  return out;
};

/** Medidor: un arco de media vuelta con el primer valor de la serie dentro del rango mín–máx. */
export const gauge: Layout = (ctx) => {
  const { ds, fmt, style, box } = ctx;
  const s = ds.series[0];
  const v = s?.values.find((x) => x !== null) ?? null;
  if (!s || v === null) return [];
  const min = style.min ?? 0, max = style.max ?? 100;
  const f = Math.max(0, Math.min(1, (v - min) / ((max - min) || 1)));
  const r = Math.max(30, Math.min(box.w / 2, box.h) - 16), at: [number, number] = [box.x + box.w / 2, box.y + Math.min(box.h - 24, r + 12)];
  const gen = d3arc<{ a0: number; a1: number }>().startAngle((d) => d.a0).endAngle((d) => d.a1).innerRadius(r * 0.68).outerRadius(r);
  const base = gen({ a0: -Math.PI / 2, a1: Math.PI / 2 }), val = gen({ a0: -Math.PI / 2, a1: -Math.PI / 2 + Math.PI * f });
  const out: Shape[] = [];
  if (base) out.push({ k: "path", d: base, at, fill: "grid", stroke: "bg", sw: 1 });
  if (val) out.push({ k: "path", d: val, at, fill: s.color, stroke: "bg", sw: 1, datum: { s: s.name, c: ds.categories[s.values.indexOf(v)] ?? s.name, v: `${fmt.num(v)} (${fmt.num(f * 100)}%)` } });
  out.push({ k: "text", x: at[0], y: at[1] - 4, text: fmt.num(v), anchor: "middle", role: "title" }, { k: "text", x: at[0] - r * 0.84, y: at[1] + 14, text: fmt.compact(min), anchor: "middle", role: "muted" }, { k: "text", x: at[0] + r * 0.84, y: at[1] + 14, text: fmt.compact(max), anchor: "middle", role: "muted" });
  return out;
};
