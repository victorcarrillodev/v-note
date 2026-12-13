import { describe, expect, it } from "vitest";
import { addColumn, addRow, cellFromText, looksLikeHeader, parseDelimited, parsePaste, pasteInto, removeColumn, removeRow, setCell, setHeader, tableFromGrid, toCsv, uniqueHeaders } from "./table";
import { toNumber } from "./numeric";
import type { Table } from "./spec";

describe("tabla (T-007, T-008, T-009)", () => {
  it("pega texto con tabulaciones, comas, comillas y filas desiguales", () => {
    expect(parsePaste("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parsePaste('x,"y, z"\n1')).toEqual([["x", "y, z"], ["1", ""]]);
    expect(parseDelimited("a;b\n1;2").delimiter).toBe(";");
    expect(parseDelimited('"di ""hola"""').grid).toEqual([['di "hola"']]);
    expect(parsePaste("")).toEqual([]);
  });
  it("convierte celdas: número, texto o vacío", () => {
    expect(cellFromText("12,5")).toBe(12.5);
    expect(cellFromText(" ")).toBeNull();
    expect(cellFromText("abc")).toBe("abc");
  });
  it("editar celdas, filas y columnas", () => {
    let t: Table = { columns: ["a", "b"], rows: [[1, 2], [3, 4]] };
    t = setCell(t, 0, 1, 9); expect(t.rows[0]).toEqual([1, 9]);
    expect(setCell(t, 5, 0, 1)).toBe(t);
    t = addRow(t); expect(t.rows).toHaveLength(3);
    t = removeRow(t, 0); expect(t.rows[0]).toEqual([3, 4]);
    t = addColumn(t, "c"); expect(t.columns).toEqual(["a", "b", "c"]); expect(t.rows[0]).toHaveLength(3);
    t = removeColumn(t, 0); expect(t.columns).toEqual(["b", "c"]);
    expect(setHeader(t, 1, "b").columns).toEqual(["b", "b (2)"]);
  });
  it("encabezados vacíos o repetidos se desambiguan (CL-3)", () => {
    expect(uniqueHeaders(["", "x", "x", " x "])).toEqual(["Col 1", "x", "x (2)", "x (3)"]);
  });
  it("pegar amplía filas y columnas", () => {
    const t = pasteInto({ columns: ["a"], rows: [[1]] }, 1, 1, [["5", "6"], ["7", "8"]]);
    expect(t.columns).toHaveLength(3);
    expect(t.rows).toEqual([[1, null, null], [null, 5, 6], [null, 7, 8]]);
  });
  it("detecta encabezado y arma la tabla", () => {
    const grid = [["Mes", "Ventas"], ["Ene", "10"], ["Feb", "20"]];
    expect(looksLikeHeader(grid)).toBe(true);
    expect(looksLikeHeader([["1", "2"], ["3", "4"]])).toBe(false);
    expect(tableFromGrid(grid, true)).toEqual({ columns: ["Mes", "Ventas"], rows: [["Ene", 10], ["Feb", 20]] });
    expect(tableFromGrid(grid.slice(1), false).columns).toEqual(["Col 1", "Col 2"]);
  });
  it("CSV con comillas y encabezados", () => {
    expect(toCsv({ columns: ["a", "b,c"], rows: [[1, 'x"y'], [null, "z"]] })).toBe('a,"b,c"\n1,"x""y"\n,z');
  });
  it("números: vacíos, texto y no finitos son ausentes", () => {
    expect([toNumber(3), toNumber("4,5"), toNumber("12%"), toNumber(""), toNumber("abc"), toNumber(NaN), toNumber(null), toNumber(Infinity)]).toEqual([3, 4.5, 12, null, null, null, null, null]);
  });
});
