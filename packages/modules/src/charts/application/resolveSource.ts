import { applyQuery, type Filter } from "@vnote/modules/content";
import { aggregate } from "../domain/aggregate";
import type { ChartSpec, ChartSource, Table } from "../domain/spec";
import type { ChartDataSource } from "../ports/chartDataSource";

export type SourceIssue = "NO_DATABASE" | "NO_COLUMN";
export type Resolved = { ok: true; table: Table } | { ok: false; reason: SourceIssue };

const filterProps = (f: Filter): string[] => (f.type === "condition" ? [f.property] : f.filters.flatMap(filterProps));

/** Calcula la tabla de una gráfica ligada a una base: filtra con el motor de las vistas y agrega (RF-4.2 a RF-4.4). */
export async function resolveSource(src: ChartSource, ds: ChartDataSource): Promise<Resolved> {
  const data = await ds.load(src.databaseId);
  if (!data) return { ok: false, reason: "NO_DATABASE" };
  const ids = new Set(["title", ...data.properties.map((p) => p.id)]);
  const used = [src.x, ...(src.y === "count" ? [] : [src.y]), ...(src.group ? [src.group] : []), ...(src.filter ? filterProps(src.filter) : [])];
  if (used.some((id) => !ids.has(id))) return { ok: false, reason: "NO_COLUMN" };
  const rows = src.filter ? applyQuery(data.rows, data.properties, { filter: src.filter }) : data.rows;
  return { ok: true, table: aggregate(rows, data.properties, src) };
}

/** Aplica la tabla calculada al spec: categoría en la columna 0 y una serie por columna restante. */
export const withResolved = (spec: ChartSpec, table: Table): ChartSpec => ({ ...spec, table, mapping: { x: 0, y: table.columns.slice(1).map((_, i) => i + 1) } });
