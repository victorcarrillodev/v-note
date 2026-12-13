import { bin, quantile, thresholdSturges } from "d3-array";
import { scaleLinear } from "d3-scale";
import { line as d3line } from "d3-shape";
import { cartesian, valueExtent } from "../axes";
import { seriesColor } from "../palette";
import type { Layout, Shape } from "../scene";

export const histogram: Layout = (ctx) => {
  const { ds, fmt, style } = ctx;
  const s = ctx.series[0];
  const vals = (s?.values ?? []).filter((v): v is number => v !== null);
  if (!s || vals.length < 2) return [];
  const bins = bin().thresholds(thresholdSturges)(vals);
  const labels = bins.map((b) => `${fmt.compact(b.x0 ?? 0)}–${fmt.compact(b.x1 ?? 0)}`);
  const c = cartesian(ctx, labels, valueExtent(ctx, [0, ...bins.map((b) => b.length)], { zero: true }), { padding: 0.04 });
  const out: Shape[] = [...c.shapes];
  bins.forEach((b, i) => {
    const y = c.value(b.length), x = c.band(String(i)) ?? 0;
    out.push({ k: "rect", x, y, w: c.band.bandwidth(), h: Math.max(0, c.value(0) - y), fill: s.color, datum: { s: s.name, c: labels[i]!, v: fmt.num(b.length) } });
    if (style.labels && b.length) out.push({ k: "text", x: x + c.band.bandwidth() / 2, y: y - 4, text: String(b.length), anchor: "middle", role: "label" });
  });
  return out;
};

export const boxplot: Layout = (ctx) => {
  const { fmt, series } = ctx;
  const data = series.map((s) => {
    const v = s.values.filter((x): x is number => x !== null).sort((a, b) => a - b);
    if (v.length < 2) return null;
    const [q1, med, q3] = [0.25, 0.5, 0.75].map((p) => quantile(v, p)!) as [number, number, number];
    const iqr = q3 - q1;
    const inside = v.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
    return { s, q1, med, q3, lo: inside[0]!, hi: inside[inside.length - 1]!, out: v.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr) };
  });
  const all = data.flatMap((d) => (d ? [d.lo, d.hi, ...d.out] : []));
  if (!all.length) return [];
  const c = cartesian(ctx, series.map((s) => s.name), valueExtent(ctx, all));
  const out: Shape[] = [...c.shapes];
  data.forEach((d, i) => {
    if (!d) return;
    const x = c.band(String(i)) ?? 0, w = c.band.bandwidth(), mid = x + w / 2;
    const text = `${fmt.num(d.lo)} · ${fmt.num(d.q1)} · ${fmt.num(d.med)} · ${fmt.num(d.q3)} · ${fmt.num(d.hi)}`;
    out.push({ k: "line", x1: mid, y1: c.value(d.lo), x2: mid, y2: c.value(d.q1), stroke: "ink" }, { k: "line", x1: mid, y1: c.value(d.q3), x2: mid, y2: c.value(d.hi), stroke: "ink" });
    out.push({ k: "rect", x, y: c.value(d.q3), w, h: Math.max(1, c.value(d.q1) - c.value(d.q3)), fill: d.s.color, opacity: 0.55, stroke: d.s.color, datum: { s: d.s.name, c: "mín · Q1 · mediana · Q3 · máx", v: text } });
    out.push({ k: "line", x1: x, y1: c.value(d.med), x2: x + w, y2: c.value(d.med), stroke: "ink" });
    for (const o of d.out) out.push({ k: "circle", cx: mid, cy: c.value(o), r: 3, fill: "none", stroke: d.s.color, datum: { s: d.s.name, c: "atípico", v: fmt.num(o) } });
  });
  return out;
};

/** Velas: las cuatro primeras columnas de valor son apertura, máximo, mínimo y cierre. */
export const candlestick: Layout = (ctx) => {
  const { ds, fmt, style } = ctx;
  const [o, h, l, cl] = ds.series.slice(0, 4);
  if (!o || !h || !l || !cl) return [];
  const all = [o, h, l, cl].flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (!all.length) return [];
  const c = cartesian(ctx, ds.categories, valueExtent(ctx, all), { padding: 0.3 });
  const up = seriesColor(style, "up", 2).color, down = seriesColor(style, "down", 1).color;
  const out: Shape[] = [...c.shapes];
  ds.categories.forEach((cat, i) => {
    const [vo, vh, vl, vc] = [o, h, l, cl].map((s) => s.values[i] ?? null) as (number | null)[];
    if (vo == null || vh == null || vl == null || vc == null) return;
    const x = c.band(String(i)) ?? 0, w = c.band.bandwidth(), mid = x + w / 2, color = vc >= vo ? up : down;
    out.push({ k: "line", x1: mid, y1: c.value(vh), x2: mid, y2: c.value(vl), stroke: "ink" });
    out.push({ k: "rect", x, y: c.value(Math.max(vo, vc)), w, h: Math.max(1, Math.abs(c.value(vo) - c.value(vc))), fill: color, datum: { s: cat, c: `${o.name} · ${h.name} · ${l.name} · ${cl.name}`, v: [vo, vh, vl, vc].map((n) => fmt.num(n)).join(" · ") } });
  });
  return out;
};

/** Pareto: barras en orden descendente y línea del porcentaje acumulado (eje derecho 0–100 %). */
export const pareto: Layout = (ctx) => {
  const { ds, fmt, style } = ctx;
  const s = ctx.series[0];
  if (!s) return [];
  const rows = ds.categories.map((c, i) => ({ c, v: Math.max(0, s.values[i] ?? 0) })).sort((a, b) => b.v - a.v);
  const total = rows.reduce((a, r) => a + r.v, 0);
  if (!total) return [];
  const c = cartesian(ctx, rows.map((r) => r.c), valueExtent(ctx, [0, rows[0]!.v], { zero: true }), { rightPad: 36 });
  const pct = scaleLinear().domain([0, 100]).range([c.plot.y + c.plot.h, c.plot.y]);
  const out: Shape[] = [...c.shapes];
  for (const t of [0, 25, 50, 75, 100]) out.push({ k: "text", x: c.plot.x + c.plot.w + 6, y: pct(t) + 4, text: `${t}%`, role: "muted" });
  let acc = 0;
  const pts: [number, number][] = [];
  rows.forEach((r, i) => {
    const x = c.band(String(i)) ?? 0, y = c.value(r.v);
    out.push({ k: "rect", x, y, w: c.band.bandwidth(), h: Math.max(0, c.value(0) - y), fill: s.color, datum: { s: s.name, c: r.c, v: fmt.num(r.v) } });
    acc += r.v;
    pts.push([x + c.band.bandwidth() / 2, pct((acc / total) * 100)]);
    if (style.labels) out.push({ k: "text", x: x + c.band.bandwidth() / 2, y: y - 4, text: fmt.compact(r.v), anchor: "middle", role: "label" });
  });
  const lineColor = seriesColor(style, "cumulative", 1).color;
  const d = d3line()(pts);
  if (d) out.push({ k: "path", d, fill: "none", stroke: lineColor, sw: 2 });
  let run = 0;
  rows.forEach((r, i) => { run += r.v; out.push({ k: "circle", cx: pts[i]![0], cy: pts[i]![1], r: 3.5, fill: lineColor, stroke: "bg", datum: { s: "%", c: r.c, v: `${fmt.num((run / total) * 100)}%` } }); });
  return out;
};

/** Combinada: la primera serie en barras y el resto en líneas sobre el mismo eje. */
export const combo: Layout = (ctx) => {
  const { ds, series, fmt, style } = ctx;
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (!all.length) return [];
  const c = cartesian(ctx, ds.categories, valueExtent(ctx, all, { zero: true }));
  const out: Shape[] = [...c.shapes];
  const zero = c.value(Math.max(0, c.value.domain()[0]!));
  series.forEach((s, si) => {
    if (si === 0) {
      ds.categories.forEach((cat, i) => {
        const v = s.values[i] ?? null;
        if (v === null) return;
        const y = c.value(v);
        out.push({ k: "rect", x: c.band(String(i)) ?? 0, y: Math.min(y, zero), w: c.band.bandwidth(), h: Math.abs(zero - y), fill: s.color, opacity: 0.85, datum: { s: s.name, c: cat, v: fmt.num(v) } });
      });
      return;
    }
    const px = (i: number) => (c.band(String(i)) ?? 0) + c.band.bandwidth() / 2;
    const d = d3line<number>().defined((i) => s.values[i] !== null).x(px).y((i) => c.value(s.values[i] ?? 0))(ds.categories.map((_, i) => i));
    if (d) out.push({ k: "path", d, fill: "none", stroke: s.color, sw: 2, ...(s.variant ? { dash: "5 3" } : {}) });
    ds.categories.forEach((cat, i) => {
      const v = s.values[i] ?? null;
      if (v === null) return;
      out.push({ k: "circle", cx: px(i), cy: c.value(v), r: 3.5, fill: s.color, stroke: "bg", datum: { s: s.name, c: cat, v: fmt.num(v) } });
      if (style.labels) out.push({ k: "text", x: px(i), y: c.value(v) - 8, text: fmt.compact(v), anchor: "middle", role: "label" });
    });
  });
  return out;
};
