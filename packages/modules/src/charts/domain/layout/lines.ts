import { area as d3area, curveLinear, curveMonotoneX, curveStepAfter, line as d3line, type CurveFactory } from "d3-shape";
import { cartesian, valueExtent } from "../axes";
import type { Layout, Shape } from "../scene";

const MAX_MARKERS = 150;

function lines(kind: "line" | "spline" | "step" | "area" | "stackedArea"): Layout {
  const curve: CurveFactory = kind === "spline" ? curveMonotoneX : kind === "step" ? curveStepAfter : curveLinear;
  return (ctx) => {
    const { ds, series, fmt, style } = ctx;
    const n = ds.categories.length;
    const stack = kind === "stackedArea";
    const filled = kind === "area" || stack;
    const base = series.map(() => [] as number[]);
    const tops = ds.categories.map((_, i) => { let acc = 0; return series.map((s) => (acc += Math.max(0, s.values[i] ?? 0))); });
    series.forEach((_, si) => ds.categories.forEach((__, i) => base[si]!.push(si === 0 ? 0 : tops[i]![si - 1]!)));
    const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
    const extent = stack ? valueExtent(ctx, [0, ...tops.map((t) => t[t.length - 1] ?? 0)], { zero: true }) : valueExtent(ctx, all, { zero: filled });
    const c = cartesian(ctx, ds.categories, extent, { padding: 0 });
    // En líneas los puntos van al centro de cada banda.
    const px = (i: number) => (c.band(String(i)) ?? 0) + c.band.bandwidth() / 2;
    const out: Shape[] = [...c.shapes];
    const every = Math.max(1, Math.ceil(n / MAX_MARKERS));
    const y0 = c.value(Math.max(extent[0], 0));
    series.forEach((s, si) => {
      const defined = (i: number) => s.values[i] !== null;
      const val = (i: number) => (stack ? tops[i]![si]! : s.values[i] ?? 0);
      const dash = s.variant ? "5 3" : undefined;
      if (filled) {
        const gen = d3area<number>().defined(defined).x(px).y1((i) => c.value(val(i))).y0((i) => (stack ? c.value(base[si]![i]!) : y0)).curve(curve);
        const d = gen(ds.categories.map((_, i) => i));
        if (d) out.push({ k: "path", d, fill: s.color, stroke: s.color, sw: 1.5, opacity: 0.35 });
      } else {
        const gen = d3line<number>().defined(defined).x(px).y((i) => c.value(val(i))).curve(curve);
        const d = gen(ds.categories.map((_, i) => i));
        if (d) out.push({ k: "path", d, fill: "none", stroke: s.color, sw: 2, ...(dash ? { dash } : {}) });
      }
      ds.categories.forEach((cat, i) => {
        if (s.values[i] == null) return;
        if (i % every === 0) out.push({ k: "circle", cx: px(i), cy: c.value(val(i)), r: 3.5, fill: s.color, stroke: "bg", datum: { s: s.name, c: cat, v: fmt.num(s.values[i]!) } });
        if (style.labels && i % every === 0) out.push({ k: "text", x: px(i), y: c.value(val(i)) - 8, text: fmt.compact(s.values[i]!), anchor: "middle", role: "label" });
      });
    });
    return out;
  };
}

export const line = lines("line"), spline = lines("spline"), step = lines("step"), area = lines("area"), stackedArea = lines("stackedArea");
