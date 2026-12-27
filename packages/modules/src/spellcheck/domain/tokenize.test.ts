// T-1 (S9): el tokenizador devuelve palabras con su posición exacta en el texto.
import { describe, it, expect } from "vitest";
import { tokenize } from "./tokenize";

const words = (t: string) => tokenize(t).map((x) => x.text);

describe("tokenize", () => {
  it("separa palabras y devuelve inicio/fin sobre el texto original", () => {
    const text = "Hola, mundo feliz";
    const toks = tokenize(text);
    expect(toks.map((t) => t.text)).toEqual(["Hola", "mundo", "feliz"]);
    for (const t of toks) expect(text.slice(t.start, t.end)).toBe(t.text);
  });
  it("conserva tildes, eñes y diéresis", () => {
    expect(words("canción pingüino año")).toEqual(["canción", "pingüino", "año"]);
  });
  it("no parte una palabra con tilde descompuesta (NFD, texto pegado de macOS o PDF; spec 018 RF-1)", () => {
    const word = "canción".normalize("NFD");
    expect(words(`una ${word}`)).toEqual(["una", word]);
  });
  it("conserva apóstrofes internos (rectos y tipográficos), no los de los bordes", () => {
    expect(words("don't it’s 'quoted'")).toEqual(["don't", "it’s", "quoted"]);
  });
  it("el guion separa palabras", () => {
    expect(words("bien-estar")).toEqual(["bien", "estar"]);
  });
  it("conserva dígitos y guion bajo dentro del token (para omitirlo después)", () => {
    expect(words("v2 snake_case")).toEqual(["v2", "snake_case"]);
  });
  it("texto vacío o solo signos no produce tokens", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize("¿?! ... --")).toEqual([]);
  });
  it("posiciones correctas con emoji (UTF-16)", () => {
    const text = "😀 hola";
    const [t] = tokenize(text);
    expect(text.slice(t!.start, t!.end)).toBe("hola");
  });
});
