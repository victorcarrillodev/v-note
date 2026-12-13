import type { Point } from "./dataset";

/** Índices que conservan la forma de una serie (Largest-Triangle-Three-Buckets). Extremos siempre incluidos. */
export function lttbIndexes(ys: readonly (number | null)[], n: number): number[] {
  const len = ys.length;
  if (n >= len || n < 3) return Array.from({ length: len }, (_, i) => i);
  const y = (i: number) => ys[i] ?? 0;
  const out = [0];
  const every = (len - 2) / (n - 2);
  let a = 0;
  for (let i = 0; i < n - 2; i++) {
    const s = Math.floor((i + 1) * every) + 1, e = Math.min(Math.floor((i + 2) * every) + 1, len);
    let avgY = 0;
    for (let j = s; j < e; j++) avgY += y(j);
    avgY /= Math.max(1, e - s);
    const avgX = (s + e - 1) / 2;
    const from = Math.floor(i * every) + 1, to = Math.floor((i + 1) * every) + 1;
    let best = -1, pick = from;
    for (let j = from; j < to; j++) {
      const area = Math.abs((a - avgX) * (y(j) - y(a)) - (a - j) * (avgY - y(a)));
      if (area > best) { best = area; pick = j; }
    }
    out.push(pick); a = pick;
  }
  out.push(len - 1);
  return out;
}

/** Reduce puntos de dispersión a ≤ n promediando por celdas de una rejilla. */
export function gridSample(points: readonly Point[], n: number): Point[] {
  if (points.length <= n) return [...points];
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const g = Math.max(1, Math.floor(Math.sqrt(n)));
  const cells = new Map<string, { sx: number; sy: number; sr: number; nr: number; n: number; series: number; label: string }>();
  for (const p of points) {
    const cx = x1 === x0 ? 0 : Math.min(g - 1, Math.floor(((p.x - x0) / (x1 - x0)) * g));
    const cy = y1 === y0 ? 0 : Math.min(g - 1, Math.floor(((p.y - y0) / (y1 - y0)) * g));
    const k = `${p.series}:${cx}:${cy}`;
    const c = cells.get(k) ?? { sx: 0, sy: 0, sr: 0, nr: 0, n: 0, series: p.series, label: p.label };
    c.sx += p.x; c.sy += p.y; c.n++;
    if (p.r !== null) { c.sr += p.r; c.nr++; }
    cells.set(k, c);
  }
  return [...cells.values()].map((c) => ({ x: c.sx / c.n, y: c.sy / c.n, r: c.nr ? c.sr / c.nr : null, series: c.series, label: c.label }));
}
