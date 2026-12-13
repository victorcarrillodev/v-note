import { looksLikeHeader, parseDelimited, tableFromGrid } from "../domain/table";
import { LIMITS, type Table } from "../domain/spec";

export type CsvPreview = { ok: true; grid: string[][]; delimiter: string; header: boolean } | { ok: false; reason: "EMPTY" | "TOO_MANY_ROWS" | "UNREADABLE" };

/** Vista previa de un CSV: detecta separador y encabezado; no toca ningún dato hasta confirmar (RF-3.4, RF-3.5). */
export function previewCsv(text: string): CsvPreview {
  if (text.includes("\u0000")) return { ok: false, reason: "UNREADABLE" };
  const { grid, delimiter } = parseDelimited(text);
  if (grid.length === 0 || grid.every((r) => r.every((c) => c.trim() === ""))) return { ok: false, reason: "EMPTY" };
  if (grid.length > LIMITS.rows + 1) return { ok: false, reason: "TOO_MANY_ROWS" };
  return { ok: true, grid, delimiter, header: looksLikeHeader(grid) };
}

export const tableFromPreview = (p: Extract<CsvPreview, { ok: true }>, header = p.header): Table => tableFromGrid(p.grid, header);
