// Spec 018 §5: anchos, orden y contenido de una fila de columnas.
import { describe, expect, it } from "vitest";
import { COLUMN_RATIOS, columnWidths, moveColumn, ratioLabel, removeColumn, resizeColumns, setColumnWidth } from "./columns";

const sum = (w: readonly number[]) => w.reduce((a, b) => a + b, 0);
const near = (got: readonly number[], want: readonly number[]) => { expect(got).toHaveLength(want.length); got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 6)); };

describe("columnWidths: lo guardado o partes iguales", () => {
  it("respeta los anchos válidos, con sus decimales", () => {
    expect(columnWidths([30.5, 69.5])).toEqual([30.5, 69.5]);
    expect(columnWidths([33.33, 33.33, 33.33])).toEqual([33.33, 33.33, 33.33]);
  });
  it.each([
    ["documento viejo", [undefined, undefined]], ["columna nueva", [50, 50, undefined]], ["columna quitada", [50, 25]], ["no suman 100", [40, 40]],
    ["bajo el mínimo", [5, 95]], ["texto", ["50", "50"]], ["no es un número", [NaN, 50]], ["infinito", [Infinity, 50]], ["negativo", [-20, 120]],
  ])("%s: partes iguales", (_, stored) => near(columnWidths(stored), stored.map(() => 100 / stored.length)));
});

it("las proporciones suman 100 y se muestran redondeadas", () => {
  for (const r of [...COLUMN_RATIOS[2]!, ...COLUMN_RATIOS[3]!]) expect(sum(r)).toBeCloseTo(100, 9);
  expect(COLUMN_RATIOS[2]!.map(ratioLabel)).toEqual(["50 / 50", "33 / 67", "67 / 33", "25 / 75", "75 / 25"]);
  expect(COLUMN_RATIOS[3]!.map(ratioLabel)).toEqual(["33 / 33 / 33", "50 / 25 / 25", "25 / 50 / 25", "25 / 25 / 50"]);
});

describe("resizeColumns", () => {
  it("reparte entre las dos vecinas y no toca la tercera", () => {
    expect(resizeColumns([50, 30, 20], 0, 42.5)).toEqual({ widths: [42.5, 37.5, 20], snapped: false });
    expect(resizeColumns([50, 30, 20], 1, 26)).toEqual({ widths: [50, 26, 24], snapped: false });
  });
  it("se detiene en el mínimo de cada lado", () => {
    expect(resizeColumns([50, 50], 0, -30).widths).toEqual([15, 85]);
    expect(resizeColumns([50, 50], 0, 200).widths).toEqual([85, 15]);
    near(resizeColumns([100 / 3, 100 / 3, 100 / 3], 1, 90).widths, [100 / 3, 200 / 3 - 15, 15]);
  });
  it.each([[26, 25], [34.3, 100 / 3], [49, 50], [66, 200 / 3], [74, 75]])("dos columnas: %d se ajusta a %d", (left, want) => {
    const r = resizeColumns([40, 60], 0, left, 1.5);
    expect(r.snapped).toBe(true);
    near(r.widths, [want, 100 - want]);
  });
  it("tres columnas: se ajusta la izquierda, la derecha o las dos por igual", () => {
    near(resizeColumns([45, 65 / 3, 100 / 3], 0, 34, 1).widths, [100 / 3, 100 / 3, 100 / 3]);
    near(resizeColumns([40, 40, 20], 0, 54.6, 1).widths, [55, 25, 20]);
    near(resizeColumns([30, 40, 30], 0, 35.4, 1).widths, [35, 35, 30]);
  });
  it("sin tolerancia no se ajusta, y nunca a algo que deje a la vecina bajo el mínimo", () => {
    expect(resizeColumns([40, 60], 0, 49.9)).toEqual({ widths: [49.9, 50.1], snapped: false });
    expect(resizeColumns([50, 50], 0, 50)).toEqual({ widths: [50, 50], snapped: false });
    expect(resizeColumns([20, 20, 60], 0, 25, 2)).toEqual({ widths: [25, 15, 60], snapped: true });
    expect(resizeColumns([18, 20, 62], 0, 24, 2)).toEqual({ widths: [23, 15, 62], snapped: false });
  });
});

describe("setColumnWidth", () => {
  it("deja el resto a las demás en la proporción que tenían", () => {
    expect(setColumnWidth([50, 50], 0, 30)).toEqual([30, 70]);
    expect(setColumnWidth([50, 50], 1, 42)).toEqual([58, 42]);
    near(setColumnWidth([50, 30, 20], 0, 25)!, [25, 45, 30]);
    near(setColumnWidth([50, 30, 20], 2, 60)!, [25, 15, 60]);
  });
  it("sin bajar a nadie del mínimo", () => {
    near(setColumnWidth([20, 65, 15], 1, 50)!, [200 / 7, 50, 150 / 7]);
    expect(setColumnWidth([20, 60, 20], 1, 70)).toEqual([15, 70, 15]);
    near(setColumnWidth([15, 25, 60], 2, 65)!, [15, 20, 65]);
  });
  it.each([[14, 2], [86, 2], [71, 3], [NaN, 2], [-20, 2]])("rechaza %d con %i columnas", (v, n) => expect(setColumnWidth(Array(n).fill(100 / n), 0, v)).toBeNull());
});

it("moveColumn cambia el orden sin perder nada", () => {
  expect(moveColumn(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
  expect(moveColumn(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
});

describe("removeColumn", () => {
  const cols = [["a", ""], ["b", "", "B"], ["c"]], blank = (b: string) => b === "";
  it("pasa el contenido al final de la anterior", () => {
    expect(removeColumn(cols, 1, blank)).toEqual([["a", "", "b", "B"], ["c"]]);
    expect(removeColumn(cols, 2, blank)).toEqual([["a", ""], ["b", "", "B", "c"]]);
  });
  it("si era la primera, al inicio de la siguiente", () => expect(removeColumn(cols, 0, blank)).toEqual([["a", "b", "", "B"], ["c"]]));
});
