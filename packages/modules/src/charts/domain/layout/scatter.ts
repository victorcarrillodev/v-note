import { scaleLinear, scaleSqrt } from "d3-scale";
import { cartesian, valueExtent } from "../axes";
import type { Layout, Shape } from "../scene";

function points(bubble: boolean): Layout {
  return (ctx) => {
    const { ds, series, fmt, style, hidden } = ctx;
    const pts = ds.points.filter((p) => !hidden.has(p.series));
    const ys = pts.map((p) => p.y), xs = pts.map((p) => p.x);
    if (!pts.length) return [];
    const ext = valueExtent(ctx, ys), [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const c = cartesian(ctx, [], ext);
    const sx = scaleLinear().domain(x0 === x1 ? [x0 - 1, x1 + 1] : [x0, x1]).nice().range([c.plot.x + 8, c.plot.x + c.plot.w - 8]);
    const rs = pts.map((p) => p.r).filter((r): r is number => r !== null);
    const rscale = scaleSqrt().domain([0, Math.max(1, ...rs)]).range([4, Math.min(30, c.plot.h / 6)]);
    const out: Shape[] = [...c.shapes];
    for (const t of sx.ticks(6)) out.push({ k: "text", x: sx(t), y: c.plot.y + c.plot.h + 14, text: fmt.compact(t), anchor: "middle", role: "muted" });
    for (const p of pts) {
      const s = series[p.series] ?? ds.series[p.series];
      const r = bubble ? rscale(p.r ?? 0) : pts.length > 1500 ? 2.5 : 4;
      out.push({ k: "circle", cx: sx(p.x), cy: c.value(p.y), r, fill: s?.color ?? "#0072B2", opacity: bubble ? 0.65 : 0.85, stroke: "bg", datum: { s: s?.name ?? "", c: `${fmt.num(p.x)}`, v: bubble && p.r !== null ? `${fmt.num(p.y)} · ${fmt.num(p.r)}` : fmt.num(p.y) } });
      if (style.labels && pts.length <= 60) out.push({ k: "text", x: sx(p.x), y: c.value(p.y) - r - 3, text: fmt.compact(p.y), anchor: "middle", role: "label" });
    }
    return out;
  };
}

export const scatter = points(false), bubble = points(true);
