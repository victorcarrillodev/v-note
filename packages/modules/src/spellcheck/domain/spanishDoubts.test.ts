import { describe, it, expect } from "vitest";
import { analyzeSpanishDoubts } from "./spanishDoubts";

describe("analyzeSpanishDoubts", () => {
  it("detecta confusiones frecuentes como «haber si», «iva a» y «osea»", () => {
    const res = analyzeSpanishDoubts("Haber si iva a venir, osea hoy.");
    expect(res.map((d) => d.text)).toEqual(["Haber si", "iva a", "osea"]);
    expect(res.map((d) => d.suggestions[0])).toEqual(["A ver si", "iba a", "o sea"]);
  });
});
