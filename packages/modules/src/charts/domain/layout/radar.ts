import { clip } from "../axes";
import type { Layout, Shape } from "../scene";

export const RADAR_MIN = 3, RADAR_MAX = 12;
const RINGS = 5;

/** Radar: polígono regular de 3 a 12 ejes (uno por categoría) con una polilínea por serie (RF-2.3). */
export const radar: Layout = (ctx) => {
  const { ds, series, fmt, style, box } = ctx;
  const n = Math.min(RADAR_MAX, ds.categories.length);
  if (n < RADAR_MIN) return [];
  const r = Math.max(20, Math.min(box.w, box.h) / 2 - 34);
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const vals = series.flatMap((s) => s.values.slice(0, n)).filter((v): v is number => v !== null);
  const max = style.max ?? (Math.max(0, ...vals) || 1), min = style.min ?? Math.min(0, ...vals);
  const span = max - min || 1;
  const ang = (i: number) => (i / n) * Math.PI * 2 - Math.PI / 2;
  const pt = (i: number, f: number): [number, number] => [cx + Math.cos(ang(i)) * r * f, cy + Math.sin(ang(i)) * r * f];
  const poly = (f: number) => Array.from({ length: n }, (_, i) => pt(i, f)).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join("") + "Z";
  const out: Shape[] = [];
  for (let k = 1; k <= RINGS; k++) {
    if (style.grid) out.push({ k: "path", d: poly(k / RINGS), fill: "none", stroke: "grid", sw: 1 });
    out.push({ k: "text", x: cx + 3, y: cy - (r * k) / RINGS - 2, text: fmt.compact(min + (span * k) / RINGS), role: "muted" });
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, 1), [lx, ly] = pt(i, 1.12);
    out.push({ k: "line", x1: cx, y1: cy, x2: x, y2: y, stroke: "grid" });
    out.push({ k: "text", x: lx, y: ly + 4, text: clip(ds.categories[i]!, 14), anchor: Math.abs(lx - cx) < 6 ? "middle" : lx > cx ? "start" : "end", role: "muted" });
  }
  for (const s of series) {
    const f = (v: number | null) => (v === null ? 0 : (v - min) / span);
    const d = Array.from({ length: n }, (_, i) => pt(i, Math.max(0, Math.min(1, f(s.values[i] ?? null))))).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join("") + "Z";
    out.push({ k: "path", d, fill: style.fill ? s.color : "none", stroke: s.color, sw: 2, opacity: style.fill ? 0.3 : 1, ...(s.variant ? { dash: "5 3" } : {}) });
    for (let i = 0; i < n; i++) {
      const v = s.values[i] ?? null;
      if (v === null) continue;
      const [x, y] = pt(i, Math.max(0, Math.min(1, f(v))));
      out.push({ k: "circle", cx: x, cy: y, r: 4, fill: s.color, stroke: "bg", datum: { s: s.name, c: ds.categories[i]!, v: fmt.num(v) } });
    }
  }
  return out;
};
