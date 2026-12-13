import type { Filter } from "@vnote/modules/content";

/** Tipos de gráfica de la v1 (spec 008, sección 4). */
export const CHART_TYPES = [
  "column", "bar", "grouped", "stacked", "stacked100",
  "line", "spline", "step", "area", "stackedArea",
  "pie", "donut", "semicircle", "radar", "scatter", "bubble",
  "heatmap", "treemap", "sunburst", "funnel", "waterfall", "gauge",
  "histogram", "boxplot", "candlestick", "pareto", "combo",
] as const;
export type ChartType = (typeof CHART_TYPES)[number];

export type Cell = string | number | null;
export type Table = { columns: string[]; rows: Cell[][] };
/** Columnas de la tabla asignadas a canales: eje X/categoría, valores, tamaño y serie. */
export type Mapping = { x?: number; y: number[]; size?: number; group?: number };

export const LEGEND_POSITIONS = ["none", "top", "bottom", "left", "right"] as const;
export type LegendPosition = (typeof LEGEND_POSITIONS)[number];
export const PALETTES = ["safe", "vivid", "mono"] as const;
export type PaletteId = (typeof PALETTES)[number];

export type ChartStyle = {
  title: string; subtitle: string;
  legend: LegendPosition; labels: boolean; grid: boolean;
  xTitle: string; yTitle: string; scale: "linear" | "log";
  min?: number; max?: number;
  palette: PaletteId; colors: Record<string, string>;
  height: number; fill: boolean;
};

export const AGG_FUNCTIONS = ["sum", "avg", "count", "min", "max"] as const;
export type AggFunction = (typeof AGG_FUNCTIONS)[number];
/** Enlace a una base de datos del espacio (RF-4). `y: "count"` cuenta filas. */
export type ChartSource = { databaseId: string; x: string; y: string; fn: AggFunction; group?: string; filter?: Filter };

export type ChartSpec = { v: 1; type: ChartType; table: Table; mapping: Mapping; style: ChartStyle; source?: ChartSource; alt?: string; snapshot?: Table };

/** El editor pide abrir el panel de un bloque recién insertado (RF-1.3). */
export const CHART_OPEN_EVENT = "vnote:chart-open";

export const LIMITS = { series: 30, rows: 5000, cells: 20000, points: 5000 } as const;

export const defaultStyle = (): ChartStyle => ({
  title: "", subtitle: "", legend: "bottom", labels: false, grid: true, xTitle: "", yTitle: "", scale: "linear",
  palette: "safe", colors: {}, height: 320, fill: true,
});

export const isChartType = (t: unknown): t is ChartType => typeof t === "string" && (CHART_TYPES as readonly string[]).includes(t);

export const sampleTable = (): Table => ({
  columns: ["Categoría", "Serie 1", "Serie 2"],
  rows: [["A", 30, 20], ["B", 50, 35], ["C", 40, 45], ["D", 65, 30], ["E", 55, 50]],
});

export const defaultMapping = (t: Table): Mapping => ({ x: 0, y: t.columns.map((_, i) => i).slice(1) });

export function newSpec(type: ChartType, table: Table = sampleTable()): ChartSpec {
  return { v: 1, type, table, mapping: defaultMapping(table), style: defaultStyle() };
}

export type ParsedSpec = { kind: "ok"; spec: ChartSpec } | { kind: "unknown"; raw: string };

const isCell = (c: unknown): c is Cell => c === null || typeof c === "string" || (typeof c === "number");

function readTable(raw: unknown): Table | null {
  const t = raw as Partial<Table> | null;
  if (!t || !Array.isArray(t.columns) || !Array.isArray(t.rows)) return null;
  if (!t.columns.every((c) => typeof c === "string")) return null;
  const n = t.columns.length;
  const rows = t.rows.map((r) => (Array.isArray(r) ? r.map((c) => (isCell(c) ? c : null)) : null));
  if (rows.some((r) => r === null)) return null;
  return { columns: t.columns as string[], rows: (rows as Cell[][]).map((r) => Array.from({ length: n }, (_, i) => r[i] ?? null)) };
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);

/** Lee el JSON del bloque. Vacío = gráfica nueva; versión futura o ilegible = se conserva intacto (RF-10.4). */
export function parseSpec(raw: string): ParsedSpec {
  if (raw.trim() === "") return { kind: "ok", spec: newSpec("column") };
  let j: Record<string, unknown>;
  try { j = JSON.parse(raw) as Record<string, unknown>; } catch { return { kind: "unknown", raw }; }
  if (!j || typeof j !== "object" || j.v !== 1 || !isChartType(j.type)) return { kind: "unknown", raw };
  const table = j.table === undefined ? sampleTable() : readTable(j.table);
  if (!table) return { kind: "unknown", raw };
  const d = defaultStyle();
  const s = (j.style ?? {}) as Record<string, unknown>;
  const m = (j.mapping ?? {}) as Record<string, unknown>;
  const col = (v: unknown): number | undefined => { const n = num(v); return n !== undefined && Number.isInteger(n) && n >= 0 && n < table.columns.length ? n : undefined; };
  const y = Array.isArray(m.y) ? m.y.map(col).filter((n): n is number => n !== undefined) : defaultMapping(table).y;
  const x = col(m.x), size = col(m.size), group = col(m.group);
  const style: ChartStyle = {
    ...d,
    title: str(s.title), subtitle: str(s.subtitle), xTitle: str(s.xTitle), yTitle: str(s.yTitle),
    legend: (LEGEND_POSITIONS as readonly unknown[]).includes(s.legend) ? (s.legend as LegendPosition) : d.legend,
    labels: s.labels === true, grid: s.grid !== false, fill: s.fill !== false,
    scale: s.scale === "log" ? "log" : "linear",
    palette: (PALETTES as readonly unknown[]).includes(s.palette) ? (s.palette as PaletteId) : d.palette,
    colors: s.colors && typeof s.colors === "object" ? Object.fromEntries(Object.entries(s.colors as Record<string, unknown>).filter(([, v]) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v as string)) as [string, string][]) : {},
    height: Math.min(900, Math.max(160, num(s.height) ?? d.height)),
  };
  const min = num(s.min), max = num(s.max);
  if (min !== undefined) style.min = min;
  if (max !== undefined) style.max = max;
  const spec: ChartSpec = { v: 1, type: j.type, table, mapping: { y, ...(x !== undefined ? { x } : {}), ...(size !== undefined ? { size } : {}), ...(group !== undefined ? { group } : {}) }, style };
  if (typeof j.alt === "string" && j.alt !== "") spec.alt = j.alt;
  if (j.source && typeof j.source === "object") {
    const o = j.source as Record<string, unknown>;
    if (typeof o.databaseId === "string" && typeof o.x === "string" && typeof o.y === "string" && (AGG_FUNCTIONS as readonly unknown[]).includes(o.fn)) {
      spec.source = { databaseId: o.databaseId, x: o.x, y: o.y, fn: o.fn as AggFunction, ...(typeof o.group === "string" ? { group: o.group } : {}), ...(o.filter ? { filter: o.filter as Filter } : {}) };
    }
  }
  return { kind: "ok", spec };
}

/** JSON determinista: mismas claves en el mismo orden, mismos bytes (RF-10.2). */
export function serializeSpec(spec: ChartSpec): string {
  const { v, type, table, mapping, style, source, alt } = spec;
  const keys = [...Object.keys(defaultStyle()), "min", "max"] as (keyof ChartStyle)[];
  const st: Record<string, unknown> = {};
  for (const k of keys) if (style[k] !== undefined) st[k] = k === "colors" ? Object.fromEntries(Object.entries(style.colors).sort(([a], [b]) => (a < b ? -1 : 1))) : style[k];
  const map: Record<string, unknown> = { y: mapping.y };
  for (const k of ["x", "size", "group"] as const) if (mapping[k] !== undefined) map[k] = mapping[k];
  const o: Record<string, unknown> = { v, type, table, mapping: map, style: st };
  if (source) o.source = source;
  if (alt) o.alt = alt;
  return JSON.stringify(o);
}

export type LimitIssue = "ROWS" | "CELLS" | "SERIES";
/** Límites de la v1 (D-4). Devuelve el primero que se supera. */
export function checkLimits(t: Table, m: Mapping): LimitIssue | null {
  if (t.rows.length > LIMITS.rows) return "ROWS";
  if (t.rows.length * t.columns.length > LIMITS.cells) return "CELLS";
  if (m.y.length > LIMITS.series) return "SERIES";
  return null;
}
