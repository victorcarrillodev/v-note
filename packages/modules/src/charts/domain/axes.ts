import { scaleBand, scaleLinear, scaleLog, type ScaleBand, type ScaleContinuousNumeric } from "d3-scale";
import type { Box, LayoutCtx, Shape } from "./scene";

export const FONT = 12;
/** Ancho aproximado de un texto en la fuente de la gráfica (sin DOM). */
export const textW = (s: string, size = FONT): number => s.length * size * 0.56;
export const clip = (s: string, max: number): string => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s);

export type Cartesian = { plot: Box; value: ScaleContinuousNumeric<number, number>; band: ScaleBand<string>; shapes: Shape[]; horizontal: boolean };

/** Extensión del eje de valores con los mínimos/máximos del estilo y una línea base en 0 si se pide. */
export function valueExtent(ctx: LayoutCtx, values: number[], opts: { zero?: boolean } = {}): [number, number] {
  const log = ctx.style.scale === "log";
  const pos = log ? values.filter((v) => v > 0) : values;
  let lo = pos.length ? Math.min(...pos) : 0, hi = pos.length ? Math.max(...pos) : 1;
  if (opts.zero && !log) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (log) lo = lo > 0 ? lo : 1;
  if (ctx.style.min !== undefined && (!log || ctx.style.min > 0)) lo = ctx.style.min;
  if (ctx.style.max !== undefined) hi = ctx.style.max;
  if (hi <= lo) hi = lo + 1;
  return [lo, hi];
}

const makeValueScale = (ctx: LayoutCtx, [lo, hi]: [number, number], range: [number, number]): ScaleContinuousNumeric<number, number> => {
  const s = ctx.style.scale === "log" ? scaleLog().domain([lo, hi]) : scaleLinear().domain([lo, hi]);
  // `nice` solo cuando el usuario no fijó el límite.
  return ctx.style.min === undefined && ctx.style.max === undefined ? s.nice().range(range) : s.range(range);
};

/** Marco cartesiano: escalas, cuadrícula, ejes, marcas y títulos de ejes. `horizontal` pone las categorías en el eje vertical. */
export function cartesian(ctx: LayoutCtx, cats: string[], extent: [number, number], opts: { horizontal?: boolean; padding?: number; rightPad?: number } = {}): Cartesian {
  const { box, style, fmt } = ctx;
  const horizontal = opts.horizontal === true;
  const probe = makeValueScale(ctx, extent, [0, 1]);
  const ticks = probe.ticks(5);
  const valLabels = ticks.map((t) => fmt.compact(t));
  const catW = Math.min(120, Math.max(0, ...cats.map((c) => textW(clip(c, 16)))));
  const left = 10 + (horizontal ? catW : Math.max(0, ...valLabels.map((l) => textW(l)))) + (style.yTitle ? 18 : 0);
  const bottom = 26 + (style.xTitle ? 18 : 0);
  const plot: Box = { x: box.x + left, y: box.y + 8, w: Math.max(10, box.w - left - 12 - (opts.rightPad ?? 0)), h: Math.max(10, box.h - bottom - 8) };
  const value = makeValueScale(ctx, extent, horizontal ? [plot.x, plot.x + plot.w] : [plot.y + plot.h, plot.y]);
  const band = scaleBand<string>().domain(cats.map((_, i) => String(i))).range(horizontal ? [plot.y, plot.y + plot.h] : [plot.x, plot.x + plot.w]).paddingInner(opts.padding ?? 0.2).paddingOuter((opts.padding ?? 0.2) / 2);
  const shapes: Shape[] = [];
  const vt = value.ticks(5);
  for (const t of vt) {
    const p = value(t);
    if (horizontal) {
      if (style.grid) shapes.push({ k: "line", x1: p, y1: plot.y, x2: p, y2: plot.y + plot.h, stroke: "grid" });
      shapes.push({ k: "text", x: p, y: plot.y + plot.h + 14, text: fmt.compact(t), anchor: "middle", role: "muted" });
    } else {
      if (style.grid) shapes.push({ k: "line", x1: plot.x, y1: p, x2: plot.x + plot.w, y2: p, stroke: "grid" });
      shapes.push({ k: "text", x: plot.x - 6, y: p + 4, text: fmt.compact(t), anchor: "end", role: "muted" });
    }
  }
  shapes.push({ k: "line", x1: plot.x, y1: plot.y + plot.h, x2: plot.x + plot.w, y2: plot.y + plot.h, stroke: "muted" }, { k: "line", x1: plot.x, y1: plot.y, x2: plot.x, y2: plot.y + plot.h, stroke: "muted" });
  // Categorías: se omiten etiquetas intermedias si no caben (CL-3: truncadas, el texto completo va en el tooltip).
  const size = horizontal ? plot.h / Math.max(1, cats.length) : plot.w / Math.max(1, cats.length);
  const every = horizontal ? Math.max(1, Math.ceil(FONT * 1.4 / Math.max(1, size))) : Math.max(1, Math.ceil((Math.min(16, Math.max(...cats.map((c) => c.length), 1)) * FONT * 0.56) / Math.max(1, size)));
  cats.forEach((c, i) => {
    if (i % every !== 0) return;
    const mid = (band(String(i)) ?? 0) + band.bandwidth() / 2;
    shapes.push(horizontal ? { k: "text", x: plot.x - 6, y: mid + 4, text: clip(c, 16), anchor: "end", role: "muted" } : { k: "text", x: mid, y: plot.y + plot.h + 14, text: clip(c, 16), anchor: "middle", role: "muted" });
  });
  if (style.xTitle) shapes.push({ k: "text", x: plot.x + plot.w / 2, y: box.y + box.h - 4, text: style.xTitle, anchor: "middle", role: "label" });
  if (style.yTitle) shapes.push({ k: "text", x: box.x + 10, y: plot.y + plot.h / 2, text: style.yTitle, anchor: "middle", role: "label", rotate: -90 });
  return { plot, value, band, shapes, horizontal };
}
