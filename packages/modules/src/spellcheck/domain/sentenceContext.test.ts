import { describe, it, expect } from "vitest";
import { sentenceContext } from "./sentenceContext";

const at = (text: string, word: string) => sentenceContext(text, text.indexOf(word), text.indexOf(word) + word.length);

describe("sentenceContext", () => {
  it("devuelve solo la frase del hallazgo, con su puntuación final", () => {
    expect(at("Primera frase. Aquí hay zzuno raro. Otra más.", "zzuno")).toEqual({ before: "Aquí hay ", after: " raro." });
    expect(at("Una línea\notra zzuno aquí\nfin", "zzuno")).toEqual({ before: "otra ", after: " aquí" });
  });
  it("un punto dentro de un número o versión no corta la frase", () => {
    expect(at("La versión 2.0 trae zzuno 3.5 veces", "zzuno")).toEqual({ before: "La versión 2.0 trae ", after: " 3.5 veces" });
  });
  it("se omite si el hallazgo es la frase entera", () => {
    expect(at("zzuno", "zzuno")).toBeUndefined();
    expect(at("Hola. zzuno. Adiós.", "zzuno")).toBeUndefined();
  });
  it("recorta en límite de palabra con «…» a unos 60 caracteres por lado", () => {
    const c = at(`${"palabra ".repeat(20)}zzuno${" palabra".repeat(20)}`, "zzuno")!;
    expect(c.before).toMatch(/^…(palabra )+$/);
    expect(c.after).toMatch(/^( palabra)+…$/);
    expect(c.before.length).toBeLessThanOrEqual(61);
    expect(c.after.length).toBeLessThanOrEqual(61);
  });
  it("quita los objetos sin texto (U+FFFC)", () => {
    expect(at("Con ￼ zzuno ￼ fin", "zzuno")).toEqual({ before: "Con ", after: " fin" });
    expect(at("￼ zzuno", "zzuno")).toBeUndefined();
  });
});
