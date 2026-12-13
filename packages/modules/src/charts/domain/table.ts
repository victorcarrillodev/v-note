import type { Cell, Table } from "./spec";

/** Parte texto delimitado (tab, `;` o `,`; autodetectado) respetando comillas. */
export function parseDelimited(text: string): { grid: string[][]; delimiter: string } {
  const src = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (src === "") return { grid: [], delimiter: "," };
  const first = src.split("\n")[0] ?? "";
  const delimiter = [..."\t;,"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const grid: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); grid.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); grid.push(row);
  return { grid, delimiter };
}

/** Texto pegado desde una hoja de cálculo → matriz rectangular (RF-3.3). */
export const parsePaste = (text: string): string[][] => {
  const { grid } = parseDelimited(text);
  const w = Math.max(0, ...grid.map((r) => r.length));
  return grid.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? ""));
};

/** Convierte lo escrito en una celda: número si lo parece, texto si no, `null` si está vacía. */
export function cellFromText(s: string): Cell {
  const t = s.trim();
  if (t === "") return null;
  const n = /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : t;
}

/** Encabezados únicos: los vacíos reciben nombre y los repetidos un sufijo (CL-3). */
export function uniqueHeaders(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n, i) => {
    const base = n.trim() === "" ? `Col ${i + 1}` : n.trim();
    const k = seen.get(base) ?? 0;
    seen.set(base, k + 1);
    return k === 0 ? base : `${base} (${k + 1})`;
  });
}

export function setCell(t: Table, r: number, c: number, v: Cell): Table {
  if (!t.rows[r] || c < 0 || c >= t.columns.length) return t;
  return { ...t, rows: t.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) };
}
export const setHeader = (t: Table, c: number, name: string): Table => ({ ...t, columns: uniqueHeaders(t.columns.map((x, i) => (i === c ? name : x))) });
export const addRow = (t: Table): Table => ({ ...t, rows: [...t.rows, t.columns.map(() => null)] });
export const removeRow = (t: Table, r: number): Table => ({ ...t, rows: t.rows.filter((_, i) => i !== r) });
export const addColumn = (t: Table, name = ""): Table => ({ columns: uniqueHeaders([...t.columns, name]), rows: t.rows.map((r) => [...r, null]) });
export const removeColumn = (t: Table, c: number): Table => ({ columns: t.columns.filter((_, i) => i !== c), rows: t.rows.map((r) => r.filter((_, i) => i !== c)) });

/** Pega una matriz desde (r, c), ampliando filas y columnas si hace falta. */
export function pasteInto(t: Table, r: number, c: number, grid: string[][]): Table {
  const width = Math.max(t.columns.length, c + Math.max(0, ...grid.map((g) => g.length)));
  const columns = uniqueHeaders([...t.columns, ...Array.from({ length: width - t.columns.length }, () => "")]);
  const rows = t.rows.map((row) => [...row, ...Array.from({ length: width - row.length }, () => null as Cell)]);
  grid.forEach((g, i) => {
    while (rows.length <= r + i) rows.push(columns.map(() => null));
    g.forEach((v, j) => { rows[r + i]![c + j] = cellFromText(v); });
  });
  return { columns, rows };
}

/** Tabla con encabezados a partir de un texto delimitado; `header` indica si la primera fila lo es. */
export function tableFromGrid(grid: string[][], header: boolean): Table {
  const w = Math.max(0, ...grid.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: w }, (_, i) => r[i] ?? "");
  const head = header && grid[0] ? pad(grid[0]) : Array.from({ length: w }, () => "");
  const body = (header ? grid.slice(1) : grid).map((r) => pad(r).map(cellFromText));
  return { columns: uniqueHeaders(head), rows: body };
}

/** ¿La primera fila parece encabezado? (ninguna celda numérica y alguna columna con números debajo). */
export function looksLikeHeader(grid: string[][]): boolean {
  if (grid.length < 2) return false;
  const isNum = (s: string) => typeof cellFromText(s) === "number";
  return grid[0]!.every((s) => !isNum(s)) && grid[0]!.some((_, i) => grid.slice(1).some((r) => isNum(r[i] ?? "")));
}

const q = (v: Cell): string => { const s = v === null ? "" : String(v); return /[",\n;\t]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** CSV de la tabla con encabezados (RF-7.3). */
export const toCsv = (t: Table): string => [t.columns.map(q).join(","), ...t.rows.map((r) => r.map(q).join(","))].join("\n");
