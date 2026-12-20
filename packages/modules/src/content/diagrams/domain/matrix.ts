import { appError, err, ok, type Result } from "@vnote/shared";
import { newId } from "@vnote/shared";
import { stableJson } from "@vnote/shared";
import { normalizeDiagramMeta, sanitizeDiagramMeta, type DiagramMeta } from "@vnote/modules/diagrams";
import { isFillColor } from "./style";

export type MLine = { id: string; title: string };
export type MItem = { id: string; text: string; row: string; col: string };
/** `colors`: color de relleno por cuadrante, con la clave `<fila>|<columna>`. */
export type Matrix = { rows: MLine[]; cols: MLine[]; items: MItem[]; colors?: Record<string, string>; meta?: DiagramMeta };
export const cellKey = (row: string, col: string): string => `${row}|${col}`;

export const emptyMatrix = (): Matrix => ({ rows: [{ id: newId(), title: "" }], cols: [{ id: newId(), title: "" }], items: [] });
/** Plantilla 2×2 clásica (importante/urgente). */
export const template2x2 = (): Matrix => ({
  rows: [{ id: newId(), title: "Importante" }, { id: newId(), title: "No importante" }],
  cols: [{ id: newId(), title: "Urgente" }, { id: newId(), title: "No urgente" }],
  items: [],
});

const line = (title: string): MLine => ({ id: newId(), title });
const colored = (rows: MLine[], cols: MLine[], fills: string[][]): Matrix => ({
  rows, cols, items: [], colors: Object.fromEntries(rows.flatMap((r, i) => cols.map((c, j) => [cellKey(r.id, c.id), fills[i]![j]!]))),
});
export const MATRIX_TEMPLATES = ["blank", "2x2", "swot", "eisenhower", "comparison"] as const;
export type MatrixTemplate = (typeof MATRIX_TEMPLATES)[number];
/** Plantillas rápidas (spec 017, RF-18); los títulos van en español y el editor los traduce al crear la matriz con `titles`. */
export function matrixFromTemplate(kind: MatrixTemplate, titles: string[] = []): Matrix {
  const T = (i: number, fallback: string) => titles[i] ?? fallback;
  switch (kind) {
    case "swot": return colored([line(T(0, "Interno")), line(T(1, "Externo"))], [line(T(2, "Positivo")), line(T(3, "Negativo"))], [["palette:green", "palette:red"], ["palette:blue", "palette:orange"]]);
    case "eisenhower": return colored([line(T(0, "Importante")), line(T(1, "No importante"))], [line(T(2, "Urgente")), line(T(3, "No urgente"))], [["palette:red", "palette:yellow"], ["palette:orange", "palette:gray"]]);
    case "comparison": return { rows: [line(T(0, "Criterio 1")), line(T(1, "Criterio 2")), line(T(2, "Criterio 3"))], cols: [line(T(3, "Opción A")), line(T(4, "Opción B"))], items: [] };
    case "2x2": return template2x2();
    default: return emptyMatrix();
  }
}
export function setCellColor(m: Matrix, row: string, col: string, color: string | null): Matrix {
  const colors = { ...m.colors };
  if (color && isFillColor(color)) colors[cellKey(row, col)] = color; else delete colors[cellKey(row, col)];
  const { colors: _o, ...rest } = m;
  return Object.keys(colors).length ? { ...rest, colors } : rest;
}
export const setMatrixMeta = (m: Matrix, patch: Partial<DiagramMeta>): Matrix => { const { meta: _o, ...rest } = m; const meta = normalizeDiagramMeta({ ...m.meta, ...patch }); return meta ? { ...rest, meta } : rest; };

/** Quita los colores de cuadrantes que ya no existen. */
const prune = (m: Matrix): Matrix => {
  if (!m.colors) return m;
  const ok2 = new Set(m.rows.flatMap((r) => m.cols.map((c) => cellKey(r.id, c.id))));
  const colors = Object.fromEntries(Object.entries(m.colors).filter(([k]) => ok2.has(k)));
  const { colors: _o, ...rest } = m;
  return Object.keys(colors).length ? { ...rest, colors } : rest;
};
const notFound = (what: string, id: string) => err(appError("NOT_FOUND", `${what} no existe`, { id }));
export const addRow = (m: Matrix, title: string, id?: string): Result<Matrix> => ok({ ...m, rows: [...m.rows, { id: id ?? newId(), title }] });
export const addCol = (m: Matrix, title: string, id?: string): Result<Matrix> => ok({ ...m, cols: [...m.cols, { id: id ?? newId(), title }] });
export const renameRow = (m: Matrix, id: string, title: string): Matrix => ({ ...m, rows: m.rows.map((r) => (r.id === id ? { ...r, title } : r)) });
export const renameCol = (m: Matrix, id: string, title: string): Matrix => ({ ...m, cols: m.cols.map((c) => (c.id === id ? { ...c, title } : c)) });

export function deleteRow(m: Matrix, id: string): Result<{ matrix: Matrix; removedItems: number }> {
  if (!m.rows.some((r) => r.id === id)) return notFound("La fila", id);
  if (m.rows.length <= 1) return err(appError("INVALID", "Una matriz necesita al menos una fila", { reason: "LAST" }));
  const items = m.items.filter((i) => i.row !== id);
  return ok({ matrix: prune({ ...m, rows: m.rows.filter((r) => r.id !== id), items }), removedItems: m.items.length - items.length });
}
export function deleteCol(m: Matrix, id: string): Result<{ matrix: Matrix; removedItems: number }> {
  if (!m.cols.some((c) => c.id === id)) return notFound("La columna", id);
  if (m.cols.length <= 1) return err(appError("INVALID", "Una matriz necesita al menos una columna", { reason: "LAST" }));
  const items = m.items.filter((i) => i.col !== id);
  return ok({ matrix: prune({ ...m, cols: m.cols.filter((c) => c.id !== id), items }), removedItems: m.items.length - items.length });
}

export function addItem(m: Matrix, row: string, col: string, text: string, id?: string): Result<{ matrix: Matrix; item: MItem }> {
  if (!m.rows.some((r) => r.id === row)) return notFound("La fila", row);
  if (!m.cols.some((c) => c.id === col)) return notFound("La columna", col);
  const item: MItem = { id: id ?? newId(), text, row, col };
  return ok({ matrix: { ...m, items: [...m.items, item] }, item });
}
export const editItem = (m: Matrix, id: string, text: string): Matrix => ({ ...m, items: m.items.map((i) => (i.id === id ? { ...i, text } : i)) });
export const deleteItem = (m: Matrix, id: string): Matrix => ({ ...m, items: m.items.filter((i) => i.id !== id) });
export function moveItem(m: Matrix, id: string, row: string, col: string): Result<Matrix> {
  if (!m.items.some((i) => i.id === id)) return notFound("El elemento", id);
  if (!m.rows.some((r) => r.id === row)) return notFound("La fila", row);
  if (!m.cols.some((c) => c.id === col)) return notFound("La columna", col);
  return ok({ ...m, items: m.items.map((i) => (i.id === id ? { ...i, row, col } : i)) });
}

export const serializeMatrix = (m: Matrix): string => { const meta = normalizeDiagramMeta(m.meta); const { colors, meta: _m, ...core } = prune(m); return stableJson({ ...core, ...(colors ? { colors } : {}), ...(meta ? { meta } : {}) }); };
export function parseMatrix(text: string): Result<Matrix> {
  if (text.trim() === "") return ok(emptyMatrix());
  const bad = (msg: string) => err(appError("INVALID", msg, { reason: "MATRIX" }));
  let raw: Partial<Matrix> | null;
  try { raw = JSON.parse(text) as Partial<Matrix> | null; } catch { return bad("La matriz está dañada"); }
  if (!raw || !Array.isArray(raw.rows) || !Array.isArray(raw.cols) || !Array.isArray(raw.items) || raw.rows.length < 1 || raw.cols.length < 1) return bad("La matriz no tiene el formato esperado");
  const lineOk = (l: Partial<MLine>) => !!l && typeof l.id === "string" && typeof l.title === "string";
  if (!raw.rows.every(lineOk) || !raw.cols.every(lineOk)) return bad("Una fila o columna de la matriz es inválida");
  const rows = new Set(raw.rows.map((r) => r.id)), cols = new Set(raw.cols.map((c) => c.id));
  if (rows.size !== raw.rows.length || cols.size !== raw.cols.length) return bad("Hay filas o columnas repetidas");
  for (const i of raw.items as Partial<MItem>[]) if (!i || typeof i.id !== "string" || typeof i.text !== "string" || !rows.has(i.row as string) || !cols.has(i.col as string)) return bad("Un elemento de la matriz es inválido");
  const r2 = raw as { colors?: unknown; meta?: unknown };
  const colors = r2.colors && typeof r2.colors === "object" ? Object.fromEntries(Object.entries(r2.colors as Record<string, unknown>).filter(([k, v]) => typeof v === "string" && isFillColor(v) && (() => { const [a, b] = k.split("|"); return rows.has(a ?? "") && cols.has(b ?? ""); })())) as Record<string, string> : {};
  const meta = normalizeDiagramMeta(sanitizeDiagramMeta(r2.meta));
  return ok({ rows: raw.rows, cols: raw.cols, items: raw.items, ...(Object.keys(colors).length ? { colors } : {}), ...(meta ? { meta } : {}) });
}
export const matrixText = (m: Matrix): string => [m.meta?.title ?? "", m.meta?.caption ?? "", ...m.rows.map((r) => r.title), ...m.cols.map((c) => c.title), ...m.items.map((i) => i.text)].filter((t) => t.trim() !== "").join("\n");
