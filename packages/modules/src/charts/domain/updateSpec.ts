import { CHART_INFO } from "./chartTypes";
import { checkLimits, defaultMapping, type ChartSpec, type ChartType, type Mapping, type Table } from "./spec";

const needsSize = (t: ChartType) => t === "bubble";

/** Cambia el tipo conservando tabla y mapeo; los canales que el tipo no usa se omiten sin borrarse (RF-2.2, RF-3.6). */
export function changeType(spec: ChartSpec, type: ChartType): ChartSpec {
  const m: Mapping = { ...spec.mapping };
  if (needsSize(type) && m.size === undefined) {
    // Burbujas: la 3.ª columna numérica como tamaño, si existe.
    const cand = m.y[1];
    if (cand !== undefined) { m.size = cand; m.y = [m.y[0]!]; }
  }
  if (type === "candlestick" && m.y.length < 4) m.y = defaultMapping(spec.table).y.slice(0, 4);
  return { ...spec, type, mapping: m };
}

export const setMapping = (spec: ChartSpec, mapping: Mapping): ChartSpec => ({ ...spec, mapping });

/** Reemplaza la tabla (editar/pegar/importar). Devuelve `null` si supera los límites (D-4). */
export function withTable(spec: ChartSpec, table: Table): ChartSpec | null {
  if (checkLimits(table, spec.mapping)) return null;
  const n = table.columns.length;
  const valid = (c: number | undefined): number | undefined => (c !== undefined && c < n ? c : undefined);
  const y = spec.mapping.y.filter((c) => c < n);
  const x = valid(spec.mapping.x), size = valid(spec.mapping.size), group = valid(spec.mapping.group);
  return { ...spec, table, mapping: { y: y.length ? y : defaultMapping(table).y, ...(x !== undefined ? { x } : {}), ...(size !== undefined ? { size } : {}), ...(group !== undefined ? { group } : {}) } };
}

/** Convierte una gráfica ligada en datos propios: conserva la instantánea y rompe el enlace (RF-4.7). */
export function toOwnData(spec: ChartSpec): ChartSpec {
  const { source: _s, ...rest } = spec;
  return rest;
}

export const hasInfo = (t: ChartType) => t in CHART_INFO;
