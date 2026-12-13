import type { Dataset } from "./dataset";
import type { Formatter } from "./format";
import type { ChartSpec } from "./spec";

export type DescribeText = { type: string; seriesWord: (n: number) => string; range: (min: string, max: string) => string; noData: string; untitled: string };

/** Texto alternativo automático: tipo, título, series y rangos (RF-8.1). El texto manual (`alt`) gana (RF-8.5). */
export function describeChart(spec: ChartSpec, ds: Dataset, fmt: Formatter, tx: DescribeText): string {
  if (spec.alt?.trim()) return spec.alt.trim();
  const title = spec.style.title.trim() || tx.untitled;
  const vals = (ds.points.length ? ds.points.map((p) => p.y) : ds.series.flatMap((s) => s.values)).filter((v): v is number => v !== null);
  if (vals.length === 0) return `${tx.type}. ${title}. ${tx.noData}`;
  const names = ds.series.map((s) => s.name).filter(Boolean).slice(0, 5).join(", ");
  const n = ds.series.length || 1;
  return `${tx.type}. ${title}. ${n} ${tx.seriesWord(n)}${names ? ` (${names})` : ""}. ${tx.range(fmt.num(Math.min(...vals)), fmt.num(Math.max(...vals)))}`;
}
