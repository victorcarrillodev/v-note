import { describe, it, expect } from "vitest";
import { analyzeTextRules } from "./textRules";

const run = (t: string, opts?: { allowBlockStart?: boolean }) =>
  analyzeTextRules(t, opts).map((f) => [f.kind, f.text, f.suggestions[0]]);

describe("analyzeTextRules", () => {
  it("palabra repetida, salvo las legítimas", () => {
    expect(run("voy a a la casa")).toEqual([]); // 1 letra: no se revisa
    expect(run("la casa de de Juan")).toEqual([["repeated", "de de", "de"]]);
    expect(run("muy muy bien, no no")).toEqual([]);
  });
  it("espacios: doble, antes de signo y falta después", () => {
    expect(run("hola  mundo")).toEqual([["spacing", "hola  ", "hola "]]);
    expect(run("hola , mundo")).toEqual([["spacing", "a ,", "a,"]]);
    expect(run("hola,mundo")).toEqual([["spacing", "hola,mundo", "hola, mundo"]]);
    expect(run("fin.Luego sigue")).toEqual([["spacing", "fin.Luego", "fin. Luego"]]);
  });
  it("mayúscula tras punto, ignorando abreviaturas compartidas con sentenceStart", () => {
    expect(run("Terminé. luego seguí")).toEqual([["capital", "Terminé. luego", "Terminé. Luego"]]);
    expect(run("Ver etc. y más; aprox. dos; Dr. juan")).toEqual([]);
  });
  it("mayúscula al inicio de párrafo solo con allowBlockStart", () => {
    expect(run("hola mundo")).toEqual([]);
    expect(run("hola mundo", { allowBlockStart: true })).toEqual([["capital", "hola", "Hola"]]);
    expect(run("index.ts funciona", { allowBlockStart: true })).toEqual([]);
  });
  it("no toca URLs, dominios, decimales ni código inline", () => {
    expect(run("mira www.Ejemplo.com y `a,b  c` y 3,5 y node.js")).toEqual([]);
  });
});
