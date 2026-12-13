import { cartesian, valueExtent } from "../axes";
import type { Layout, Shape } from "../scene";

const nn = (v: number | null): number => v ?? 0;

/** Columnas, barras, agrupadas, apiladas y apiladas al 100 %. */
function bars(mode: "single" | "singleH" | "grouped" | "stacked" | "stacked100"): Layout {
  return (ctx) => {
    const { ds, fmt, style } = ctx;
    const series = mode === "single" || mode === "singleH" ? ctx.series.slice(0, 1) : ctx.series;
    const stacked = mode === "stacked" || mode === "stacked100";
    const horizontal = mode === "singleH";
    const n = ds.categories.length;
    const totals = ds.categories.map((_, i) => series.reduce((a, s) => a + Math.max(0, nn(s.values[i] ?? null)), 0));
    const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
    const extent: [number, number] = mode === "stacked100" ? [0, 100] : stacked ? valueExtent(ctx, [0, ...totals, ...all.filter((v) => v < 0)], { zero: true }) : valueExtent(ctx, all, { zero: true });
    const c = cartesian(ctx, ds.categories, extent, { horizontal });
    const out: Shape[] = [...c.shapes];
    const zero = c.value(Math.max(extent[0], Math.min(extent[1], 0)));
    for (let i = 0; i < n; i++) {
      const start = c.band(String(i)) ?? 0, bw = c.band.bandwidth();
      let acc = 0;
      series.forEach((s, si) => {
        const raw = s.values[i] ?? null;
        if (raw === null) return;
        const v = mode === "stacked100" ? (totals[i]! > 0 ? (Math.max(0, raw) / totals[i]!) * 100 : 0) : raw;
        let a: number, b: number;
        if (stacked) { a = c.value(acc); b = c.value(acc + v); acc += v; } else { a = zero; b = c.value(v); }
        const slot = stacked ? bw : bw / series.length;
        const off = start + (stacked ? 0 : si * slot);
        const lo = Math.min(a, b), len = Math.max(0, Math.abs(b - a));
        const datum = { s: s.name, c: ds.categories[i]!, v: mode === "stacked100" ? `${fmt.num(raw)} (${fmt.num(v)}%)` : fmt.num(raw) };
        const style2 = s.variant ? { opacity: 0.7, stroke: "ink" } : {};
        out.push(horizontal ? { k: "rect", x: lo, y: off, w: len, h: slot, fill: s.color, datum, ...style2 } : { k: "rect", x: off, y: lo, w: slot, h: len, fill: s.color, datum, ...style2 });
        if (style.labels && len > 14) {
          const txt = fmt.compact(mode === "stacked100" ? v : raw);
          out.push(horizontal ? { k: "text", x: lo + len / 2, y: off + slot / 2 + 4, text: txt, anchor: "middle", role: "label" } : { k: "text", x: off + slot / 2, y: (stacked ? lo + len / 2 + 4 : lo - 4), text: txt, anchor: "middle", role: "label" });
        }
      });
    }
    return out;
  };
}

export const column = bars("single"), bar = bars("singleH"), grouped = bars("grouped"), stacked = bars("stacked"), stacked100 = bars("stacked100");
