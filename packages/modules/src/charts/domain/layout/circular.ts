import { arc as d3arc, pie as d3pie } from "d3-shape";
import { seriesColor } from "../palette";
import type { Layout, LayoutCtx, Shape } from "../scene";

/** Colores por categoría (pastel y afines): la leyenda lista categorías, no series. */
export const categoryColors = (ctx: Pick<LayoutCtx, "ds" | "style">) => ctx.ds.categories.map((c, i) => seriesColor(ctx.style, c, i));

function circular(kind: "pie" | "donut" | "semicircle"): Layout {
  return (ctx) => {
    const { ds, fmt, style, box, hidden } = ctx;
    const s = ds.series[0];
    if (!s) return [];
    const colors = categoryColors(ctx);
    const items = ds.categories.map((c, i) => ({ c, i, v: hidden.has(i) ? 0 : Math.max(0, s.values[i] ?? 0) })).filter((d) => d.v > 0);
    const total = items.reduce((a, d) => a + d.v, 0);
    if (total === 0) return [];
    const half = kind === "semicircle";
    const r = Math.max(10, Math.min(box.w / 2, half ? box.h : box.h / 2) - 14);
    const at: [number, number] = [box.x + box.w / 2, half ? box.y + Math.min(box.h - 10, r + 14) : box.y + box.h / 2];
    const inner = kind === "pie" ? 0 : r * 0.58;
    const gen = d3arc<{ startAngle: number; endAngle: number }>().innerRadius(inner).outerRadius(r).padAngle(0.01);
    const arcs = d3pie<(typeof items)[number]>().value((d) => d.v).sort(null).startAngle(half ? -Math.PI / 2 : 0).endAngle(half ? Math.PI / 2 : Math.PI * 2)(items);
    const out: Shape[] = [];
    for (const a of arcs) {
      const d = gen(a);
      if (!d) continue;
      const pct = (a.data.v / total) * 100;
      out.push({ k: "path", d, at, fill: colors[a.data.i]!.color, stroke: "bg", sw: 1.5, datum: { s: s.name, c: a.data.c, v: `${fmt.num(a.data.v)} (${fmt.num(pct)}%)` } });
    }
    if (style.labels) for (const a of arcs) {
      const pct = (a.data.v / total) * 100;
      if (pct < 4) continue;
      const mid = (a.startAngle + a.endAngle) / 2, rr = (inner + r) / 2;
      out.push({ k: "text", x: at[0] + Math.sin(mid) * rr, y: at[1] - Math.cos(mid) * rr + 4, text: `${fmt.num(Math.round(pct))}%`, anchor: "middle", role: "label", fill: "#FFFFFF" });
    }
    return out;
  };
}

export const pie = circular("pie"), donut = circular("donut"), semicircle = circular("semicircle");
