import type { Property, QueryRow } from "@vnote/modules/content";
import { toNumber } from "./numeric";
import type { AggFunction, Cell, ChartSource, Table } from "./spec";

const EMPTY = "(vacío)";
const DATE_LIKE = /^\d{4}-\d{2}-\d{2}/;

/** Claves de agrupación de un valor de celda: las etiquetas múltiples se reparten; las fechas usan solo el día. */
export function keysOf(v: unknown): string[] {
  if (v === null || v === undefined || v === "") return [EMPTY];
  if (Array.isArray(v)) return v.length ? v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))) : [EMPTY];
  if (typeof v === "object") { const s = (v as { start?: unknown }).start; return [typeof s === "string" ? s.slice(0, 10) : EMPTY]; }
  return [String(v)];
}

const reduce = (fn: AggFunction, vals: number[], count: number): number | null => {
  if (fn === "count") return count;
  if (vals.length === 0) return null;
  if (fn === "sum") return vals.reduce((a, b) => a + b, 0);
  if (fn === "avg") return vals.reduce((a, b) => a + b, 0) / vals.length;
  return fn === "min" ? Math.min(...vals) : Math.max(...vals);
};

const valueOf = (row: QueryRow, id: string): unknown => (id === "title" ? row.title : row.values[id]);

/** Agrupa y agrega las filas de una base: tabla ancha (categoría × series) lista para graficar (RF-4.2, RF-4.3). */
export function aggregate(rows: readonly QueryRow[], props: readonly Property[], src: ChartSource): Table {
  const name = (id: string) => (id === "title" ? "Título" : props.find((p) => p.id === id)?.name ?? id);
  const cats: string[] = [], groups: string[] = [];
  const bucket = new Map<string, { vals: number[]; n: number }>();
  for (const r of rows) {
    const xs = keysOf(valueOf(r, src.x));
    const gs = src.group ? keysOf(valueOf(r, src.group)) : [""];
    const y = src.y === "count" ? null : toNumber(valueOf(r, src.y) as Cell);
    for (const x of xs) for (const g of gs) {
      if (!cats.includes(x)) cats.push(x);
      if (!groups.includes(g)) groups.push(g);
      const k = `${x}\u0000${g}`;
      const b = bucket.get(k) ?? { vals: [], n: 0 };
      b.n++; if (y !== null) b.vals.push(y);
      bucket.set(k, b);
    }
  }
  if (cats.length && cats.every((c) => DATE_LIKE.test(c) || c === EMPTY)) cats.sort((a, b) => (a === EMPTY ? 1 : b === EMPTY ? -1 : a < b ? -1 : 1));
  const yName = src.y === "count" ? "Conteo" : name(src.y);
  const columns = [name(src.x), ...groups.map((g) => (g === "" ? yName : g))];
  return { columns, rows: cats.map((c) => [c, ...groups.map((g) => { const b = bucket.get(`${c}\u0000${g}`); return b ? reduce(src.fn, b.vals, b.n) : null; })]) };
}
