import { describe, expect, it } from "vitest";
import { MATRIX_TEMPLATES, cellKey, deleteRow, matrixFromTemplate, matrixText, parseMatrix, serializeMatrix, setCellColor, setMatrixMeta } from "./matrix";

describe("plantillas y colores de matriz (spec 017, T-035)", () => {
  it("las plantillas rápidas son válidas y SWOT/Eisenhower traen un color por cuadrante", () => {
    for (const k of MATRIX_TEMPLATES) { const m = matrixFromTemplate(k); expect(parseMatrix(serializeMatrix(m)).ok, k).toBe(true); }
    expect(Object.keys(matrixFromTemplate("swot").colors!)).toHaveLength(4);
    expect(Object.keys(matrixFromTemplate("eisenhower").colors!)).toHaveLength(4);
    expect(matrixFromTemplate("comparison").rows).toHaveLength(3);
    expect(matrixFromTemplate("swot", ["F", "O", "x", "y"]).rows[0]!.title).toBe("F");
  });
  it("el color por cuadrante y los metadatos viajan; un color inválido o de una celda inexistente se descarta", () => {
    let m = matrixFromTemplate("2x2");
    const [r, c] = [m.rows[0]!.id, m.cols[0]!.id];
    m = setMatrixMeta(setCellColor(m, r, c, "palette:green"), { title: "Prioridades" });
    const back = parseMatrix(serializeMatrix(m));
    expect(back.ok && back.value.colors?.[cellKey(r, c)]).toBe("palette:green");
    expect(back.ok && back.value.meta?.title).toBe("Prioridades");
    expect(matrixText(m).startsWith("Prioridades")).toBe(true);
    expect(setCellColor(m, r, c, "basura").colors).toBeUndefined();
    const raw = JSON.parse(serializeMatrix(m)); raw.colors["no|existe"] = "palette:red";
    expect(parseMatrix(JSON.stringify(raw)).ok && Object.keys((parseMatrix(JSON.stringify(raw)) as { value: { colors: object } }).value.colors)).toEqual([cellKey(r, c)]);
  });
  it("al borrar una fila se quitan los colores de sus cuadrantes", () => {
    const m = setCellColor(matrixFromTemplate("2x2"), "x", "y", null);
    const t = matrixFromTemplate("swot");
    const r = deleteRow(t, t.rows[0]!.id);
    expect(r.ok && Object.keys(r.value.matrix.colors ?? {}).every((k) => k.startsWith(t.rows[1]!.id))).toBe(true);
    expect(m.colors).toBeUndefined();
  });
});
