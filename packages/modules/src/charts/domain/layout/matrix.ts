import { hierarchy, partition, treemap as d3treemap, treemapSquarify } from "d3-hierarchy";
import { arc as d3arc } from "d3-shape";
import { DIVERGING, SEQUENTIAL, ramp, seriesColor } from "../palette";
import type { Layout, Shape } from "../scene";

/** Mapa de calor: filas = categorías, columnas = series; color por rampa secuencial (o divergente si hay negativos). */
export const heatmap: Layout = (ctx) => {
  const { ds, series, fmt, style, box } = ctx;
  const vals = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (!vals.length) return [];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const diverging = lo < 0 && hi > 0;
  const colorOf = (v: number) => (diverging ? ramp(DIVERGING, 0.5 + (v / Math.max(Math.abs(lo), Math.abs(hi))) / 2) : ramp(SEQUENTIAL, hi === lo ? 1 : (v - lo) / (hi - lo)));
  const left = 10 + Math.min(120, Math.max(...ds.categories.map((c) => Math.min(c.length, 16)), 1) * 6.8);
  const top = 28, plot = { x: box.x + left, y: box.y + top, w: Math.max(10, box.w - left - 12), h: Math.max(10, box.h - top - 12) };
  const cw = plot.w / Math.max(1, series.length), ch = plot.h / Math.max(1, ds.categories.length);
  const out: Shape[] = [];
  series.forEach((s, j) => out.push({ k: "text", x: plot.x + j * cw + cw / 2, y: plot.y - 8, text: s.name.length > 12 ? `${s.name.slice(0, 11)}…` : s.name, anchor: "middle", role: "muted" }));
  ds.categories.forEach((c, i) => {
    out.push({ k: "text", x: plot.x - 6, y: plot.y + i * ch + ch / 2 + 4, text: c.length > 16 ? `${c.slice(0, 15)}…` : c, anchor: "end", role: "muted" });
    series.forEach((s, j) => {
      const v = s.values[i] ?? null;
      if (v === null) { out.push({ k: "rect", x: plot.x + j * cw, y: plot.y + i * ch, w: cw - 1, h: ch - 1, fill: "none", stroke: "grid" }); return; }
      out.push({ k: "rect", x: plot.x + j * cw, y: plot.y + i * ch, w: cw - 1, h: ch - 1, fill: colorOf(v), datum: { s: s.name, c, v: fmt.num(v) } });
      if (style.labels && cw > 28 && ch > 14) out.push({ k: "text", x: plot.x + j * cw + cw / 2, y: plot.y + i * ch + ch / 2 + 4, text: fmt.compact(v), anchor: "middle", role: "label", fill: (diverging ? Math.abs(v) / Math.max(Math.abs(lo), Math.abs(hi)) : (v - lo) / ((hi - lo) || 1)) > 0.55 ? "#FFFFFF" : "#1F1F1F" });
    });
  });
  return out;
};

type Node = { name: string; value?: number; children?: Node[]; leaf?: number };

function tree(ctx: Parameters<Layout>[0]): Node {
  const { ds, hidden } = ctx;
  const s = ds.series[0]!;
  const leaves = ds.categories.map((c, i) => ({ name: c, value: hidden.has(i) ? 0 : Math.max(0, s.values[i] ?? 0), leaf: i })).filter((l) => l.value > 0);
  if (!ds.parents) return { name: "", children: leaves };
  const groups = new Map<string, Node[]>();
  for (const l of leaves) { const p = ds.parents[l.leaf] ?? ""; groups.set(p, [...(groups.get(p) ?? []), l]); }
  return { name: "", children: [...groups.entries()].map(([name, children]) => ({ name, children })) };
}

export const treemap: Layout = (ctx) => {
  const { ds, fmt, style, box } = ctx;
  const s = ds.series[0];
  if (!s) return [];
  const root = hierarchy<Node>(tree(ctx)).sum((d) => d.value ?? 0);
  if (!root.value) return [];
  d3treemap<Node>().tile(treemapSquarify).size([box.w, box.h]).paddingInner(2).paddingTop((d) => (d.depth === 1 && ds.parents ? 16 : 0))(root);
  const out: Shape[] = [];
  const total = root.value;
  for (const n of root.descendants()) {
    const t = n as unknown as { x0: number; y0: number; x1: number; y1: number };
    if (n.depth === 1 && ds.parents) { out.push({ k: "text", x: box.x + t.x0 + 3, y: box.y + t.y0 + 12, text: n.data.name, role: "muted" }); continue; }
    if (!n.data.leaf && n.data.leaf !== 0) continue;
    const w = t.x1 - t.x0, h = t.y1 - t.y0;
    const color = seriesColor(style, n.data.name, n.data.leaf).color;
    out.push({ k: "rect", x: box.x + t.x0, y: box.y + t.y0, w, h, fill: color, stroke: "bg", datum: { s: s.name, c: n.data.name, v: `${fmt.num(n.value ?? 0)} (${fmt.num(((n.value ?? 0) / total) * 100)}%)` } });
    if (w > 46 && h > 18) out.push({ k: "text", x: box.x + t.x0 + 5, y: box.y + t.y0 + 14, text: n.data.name.length > Math.floor(w / 7) ? `${n.data.name.slice(0, Math.max(1, Math.floor(w / 7) - 1))}…` : n.data.name, role: "label", fill: "#FFFFFF" });
  }
  return out;
};

export const sunburst: Layout = (ctx) => {
  const { ds, fmt, style, box } = ctx;
  const s = ds.series[0];
  if (!s) return [];
  const root = hierarchy<Node>(tree(ctx)).sum((d) => d.value ?? 0);
  if (!root.value) return [];
  const r = Math.max(20, Math.min(box.w, box.h) / 2 - 10);
  partition<Node>().size([Math.PI * 2, r])(root);
  const depthMax = Math.max(1, root.height);
  const ring = r / (depthMax + 0.6);
  const gen = d3arc<{ a0: number; a1: number; d: number }>().startAngle((d) => d.a0).endAngle((d) => d.a1).innerRadius((d) => d.d * ring).outerRadius((d) => (d.d + 1) * ring - 1).padAngle(0.005);
  const at: [number, number] = [box.x + box.w / 2, box.y + box.h / 2];
  const out: Shape[] = [];
  for (const n of root.descendants()) {
    if (n.depth === 0) continue;
    const t = n as unknown as { x0: number; x1: number };
    const leafIdx = n.data.leaf ?? (n.children?.[0]?.data.leaf ?? 0);
    const d = gen({ a0: t.x0, a1: t.x1, d: n.depth - 0.4 });
    if (!d) continue;
    out.push({ k: "path", d, at, fill: seriesColor(style, n.data.name, leafIdx).color, stroke: "bg", sw: 1, datum: { s: s.name, c: n.data.name, v: `${fmt.num(n.value ?? 0)} (${fmt.num(((n.value ?? 0) / root.value) * 100)}%)` } });
  }
  return out;
};
