import type { Dataset } from "./dataset";
import type { ChartSpec, ChartType } from "./spec";

export type Family = "bars" | "lines" | "circular" | "radar" | "scatter" | "matrix" | "flow" | "stats";
type Info = { family: Family; /** Devuelve el motivo si faltan datos para este tipo (RF-2.4). */ needs: (ds: Dataset, spec: ChartSpec) => string | null };

const anyData = (ds: Dataset): string | null => (ds.series.some((s) => s.values.some((v) => v !== null)) ? null : "noData");
const cats = (min: number, code: string) => (ds: Dataset): string | null => anyData(ds) ?? (ds.categories.length >= min ? null : code);

/** Registro de tipos: añadir un tipo es una entrada aquí + su layout (D-6). */
export const CHART_INFO: Record<ChartType, Info> = {
  column: { family: "bars", needs: anyData }, bar: { family: "bars", needs: anyData }, grouped: { family: "bars", needs: anyData },
  stacked: { family: "bars", needs: anyData }, stacked100: { family: "bars", needs: anyData },
  line: { family: "lines", needs: anyData }, spline: { family: "lines", needs: anyData }, step: { family: "lines", needs: anyData },
  area: { family: "lines", needs: anyData }, stackedArea: { family: "lines", needs: anyData },
  pie: { family: "circular", needs: (ds) => anyData(ds) ?? (ds.series[0]?.values.some((v) => (v ?? 0) > 0) ? null : "noPositive") },
  donut: { family: "circular", needs: (ds) => anyData(ds) ?? (ds.series[0]?.values.some((v) => (v ?? 0) > 0) ? null : "noPositive") },
  semicircle: { family: "circular", needs: (ds) => anyData(ds) ?? (ds.series[0]?.values.some((v) => (v ?? 0) > 0) ? null : "noPositive") },
  radar: { family: "radar", needs: cats(3, "radarAxes") },
  scatter: { family: "scatter", needs: (ds) => (ds.points.length ? null : "noData") },
  bubble: { family: "scatter", needs: (ds, s) => (ds.points.length ? (s.mapping.size === undefined ? "bubbleSize" : null) : "noData") },
  heatmap: { family: "matrix", needs: (ds) => anyData(ds) ?? (ds.series.length >= 1 && ds.categories.length >= 1 ? null : "heatmapShape") },
  treemap: { family: "matrix", needs: (ds) => anyData(ds) ?? (ds.series[0]?.values.some((v) => (v ?? 0) > 0) ? null : "noPositive") },
  sunburst: { family: "matrix", needs: (ds) => anyData(ds) ?? (ds.series[0]?.values.some((v) => (v ?? 0) > 0) ? null : "noPositive") },
  funnel: { family: "flow", needs: (ds) => anyData(ds) ?? (ds.series[0]?.values.some((v) => (v ?? 0) > 0) ? null : "noPositive") },
  waterfall: { family: "flow", needs: anyData },
  gauge: { family: "flow", needs: anyData },
  histogram: { family: "stats", needs: (ds) => (ds.series[0]?.values.filter((v) => v !== null).length ?? 0) >= 2 ? null : "histogramData" },
  boxplot: { family: "stats", needs: (ds) => (ds.series.some((s) => s.values.filter((v) => v !== null).length >= 2) ? null : "boxData") },
  candlestick: { family: "stats", needs: (ds, s) => (s.mapping.y.length < 4 ? "ohlc" : anyData(ds)) },
  pareto: { family: "stats", needs: anyData },
  combo: { family: "stats", needs: (ds) => anyData(ds) ?? (ds.series.length >= 2 ? null : "comboSeries") },
};

export const FAMILIES: readonly Family[] = ["bars", "lines", "circular", "radar", "scatter", "matrix", "flow", "stats"];
export const typesOf = (f: Family): ChartType[] => (Object.keys(CHART_INFO) as ChartType[]).filter((t) => CHART_INFO[t].family === f);
