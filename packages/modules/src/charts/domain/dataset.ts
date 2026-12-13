import { toNumber, label } from "./numeric";
import { seriesColor } from "./palette";
import { lttbIndexes, gridSample } from "./sample";
import { LIMITS, type ChartSpec, type ChartType } from "./spec";

export type Series = { name: string; index: number; color: string; variant: number; values: (number | null)[] };
export type Point = { x: number; y: number; r: number | null; series: number; label: string };
export type Warning = { code: "omitted" | "sampled" | "mixedAxis" | "negativeOmitted" | "paletteRepeat" | "seriesLimit" | "radarTruncated"; n?: number; from?: number; to?: number };

/** Datos listos para dibujar: lo que resulta de la tabla, el mapeo y los límites (RF-2.5, RF-9.2). */
export type Dataset = {
  categories: string[]; series: Series[]; points: Point[];
  /** Padre de cada categoría (treemap y sunburst); `null` si no hay agrupación. */
  parents: string[] | null;
  omitted: number; sampled: boolean; total: number; warnings: Warning[];
};

/** Tipos que no admiten valores negativos: se omiten con aviso (CL-2). */
const POSITIVE_ONLY: ReadonlySet<ChartType> = new Set(["pie", "donut", "semicircle", "treemap", "sunburst", "funnel"]);
const HIERARCHICAL: ReadonlySet<ChartType> = new Set(["treemap", "sunburst"]);
const POINT_TYPES: ReadonlySet<ChartType> = new Set(["scatter", "bubble"]);
const DATE_LIKE = /^\d{4}-\d{2}-\d{2}/;

export const SAMPLE_THRESHOLD = LIMITS.points;

export function buildDataset(spec: ChartSpec): Dataset {
  const { table, mapping, style, type } = spec;
  const rows = table.rows;
  const warnings: Warning[] = [];
  const xs = mapping.x === undefined ? rows.map((_, i) => String(i + 1)) : rows.map((r) => label(r[mapping.x!]));
  const yCols = mapping.y.slice(0, LIMITS.series);
  if (mapping.y.length > LIMITS.series) warnings.push({ code: "seriesLimit", n: mapping.y.length - LIMITS.series });

  // Eje mixto (CL-5): fechas o números mezclados con texto se tratan como categorías.
  if (mapping.x !== undefined) {
    const kinds = new Set(xs.filter((s) => s !== "").map((s) => (DATE_LIKE.test(s) || toNumber(s) !== null ? "n" : "t")));
    if (kinds.size > 1) warnings.push({ code: "mixedAxis" });
  }

  let categories = xs;
  let series: Series[] = [];
  let points: Point[] = [];
  let parents: string[] | null = null;
  let omitted = 0;
  const total = rows.length * Math.max(1, yCols.length);
  const mk = (name: string, index: number, values: (number | null)[]): Series => ({ name, index, ...seriesColor(style, name, index), values });

  if (POINT_TYPES.has(type)) {
    const yi = yCols[0];
    const numericX = mapping.x !== undefined && rows.every((r) => toNumber(r[mapping.x!]) !== null || r[mapping.x!] === null);
    if (mapping.x !== undefined && !numericX) warnings.push({ code: "mixedAxis" });
    const groups: string[] = [];
    rows.forEach((r, i) => {
      const y = yi === undefined ? null : toNumber(r[yi]);
      const x = mapping.x === undefined || !numericX ? i + 1 : toNumber(r[mapping.x]);
      if (y === null || x === null) { omitted++; return; }
      const g = mapping.group === undefined ? "" : label(r[mapping.group]);
      let s = groups.indexOf(g);
      if (s < 0) { groups.push(g); s = groups.length - 1; }
      points.push({ x, y, r: mapping.size === undefined ? null : toNumber(r[mapping.size]), series: s, label: xs[i] ?? "" });
    });
    series = (groups.length ? groups : [yi === undefined ? "" : table.columns[yi] ?? ""]).map((n, i) => mk(n, i, []));
    categories = [];
  } else if (mapping.group !== undefined && yCols[0] !== undefined && !HIERARCHICAL.has(type)) {
    // Una serie por cada valor distinto de la columna de agrupación (suma de coincidentes).
    const cats: string[] = [], gs: string[] = [];
    const acc = new Map<string, number>();
    rows.forEach((r, i) => {
      const g = label(r[mapping.group!]);
      if (!cats.includes(xs[i]!)) cats.push(xs[i]!);
      if (!gs.includes(g)) gs.push(g);
      const v = toNumber(r[yCols[0]!]);
      if (v === null) { omitted++; return; }
      const k = `${xs[i]}\u0000${g}`;
      acc.set(k, (acc.get(k) ?? 0) + v);
    });
    categories = cats;
    series = gs.slice(0, LIMITS.series).map((g, i) => mk(g, i, cats.map((c) => acc.get(`${c}\u0000${g}`) ?? null)));
  } else {
    series = yCols.map((c, i) => mk(table.columns[c] ?? `Serie ${i + 1}`, i, rows.map((r) => {
      const v = toNumber(r[c]);
      if (v === null) omitted++;
      return v;
    })));
    if (HIERARCHICAL.has(type) && mapping.group !== undefined) parents = rows.map((r) => label(r[mapping.group!]));
  }

  if (POSITIVE_ONLY.has(type)) {
    let neg = 0;
    for (const s of series) s.values = s.values.map((v) => (v !== null && v < 0 ? (neg++, null) : v));
    if (neg) warnings.push({ code: "negativeOmitted", n: neg });
  }

  // Muestreo (RF-9.2): series ordenadas con LTTB (índices compartidos); dispersión por rejilla.
  let sampled = false;
  if (!POINT_TYPES.has(type) && categories.length > SAMPLE_THRESHOLD && series[0] && !HIERARCHICAL.has(type)) {
    const keep = lttbIndexes(series[0].values, SAMPLE_THRESHOLD);
    warnings.push({ code: "sampled", from: categories.length, to: keep.length });
    categories = keep.map((i) => categories[i]!);
    series = series.map((s) => ({ ...s, values: keep.map((i) => s.values[i] ?? null) }));
    sampled = true;
  } else if (POINT_TYPES.has(type) && points.length > SAMPLE_THRESHOLD) {
    const from = points.length;
    points = gridSample(points, SAMPLE_THRESHOLD);
    warnings.push({ code: "sampled", from, to: points.length });
    sampled = true;
  }
  if (omitted) warnings.push({ code: "omitted", n: omitted });
  if (series.length > 8) warnings.push({ code: "paletteRepeat" });
  return { categories, series, points, parents, omitted, sampled, total, warnings };
}
