import { describe, it, expect } from "vitest";
import {
  autoCorrectWord,
  looksLikeEnglishContext,
  replacementFor,
  resolveAutoCorrect,
  safeFixForFinding,
  SAFE_CORRECTIONS_EN,
  SAFE_CORRECTIONS_ES,
} from "./autoCorrect";
import { isMexicanism } from "./mexicanisms";

describe("autoCorrectWord", () => {
  it("corrige español seguro respetando mayúsculas", () => {
    expect(autoCorrectWord("tambien")).toBe("también");
    expect(autoCorrectWord("Tambien")).toBe("También");
    expect(autoCorrectWord("TAMBIEN")).toBe("TAMBIÉN");
    expect(autoCorrectWord("aver")).toBe("a ver");
    expect(autoCorrectWord("otrografia")).toBe("ortografía");
    expect(autoCorrectWord("probelmas")).toBe("problemas");
    expect(autoCorrectWord("bilingue")).toBe("bilingüe");
    expect(autoCorrectWord("informacion")).toBe("información");
  });

  it("corrige inglés seguro respetando mayúsculas y solo capitaliza 'i' en contexto inglés", () => {
    expect(autoCorrectWord("teh")).toBe("the");
    expect(autoCorrectWord("Teh")).toBe("The");
    expect(autoCorrectWord("recieve")).toBe("receive");
    expect(autoCorrectWord("dont")).toBe("don't");
    expect(autoCorrectWord("Dont")).toBe("Don't");
    expect(autoCorrectWord("DONT")).toBe("DON'T");
    expect(autoCorrectWord("i")).toBeUndefined();
    expect(autoCorrectWord("i", { englishContext: true })).toBe("I");
    expect(autoCorrectWord("I", { englishContext: true })).toBeUndefined();
  });

  it("no incluye colisiones ES/EN ni palabras ambiguas en español", () => {
    const forbidden = [
      "util", "modulo", "indices", "version", "decision", "conclusion", "extension",
      "dimension", "revision", "precision", "division", "fusion", "confusion", "region",
      "opinion", "union", "sera", "esta", "mas", "solo", "seria", "sabia", "publico",
      "practico", "titulo", "calculo", "limite", "articulo", "vinculo",
    ];
    for (const w of forbidden) {
      expect(SAFE_CORRECTIONS_ES[w], w).toBeUndefined();
      expect(SAFE_CORRECTIONS_EN[w], w).toBeUndefined();
    }
    expect(autoCorrectWord("casa")).toBeUndefined();
  });

  it("mexicanismos", () => {
    expect(isMexicanism("Ahorita")).toBe(true);
    expect(isMexicanism("casa")).toBe(false);
  });
});

describe("looksLikeEnglishContext", () => {
  it("detecta contexto inglés cuando es idioma principal o hay palabras inglesas previas", () => {
    expect(looksLikeEnglishContext("I think ", true)).toBe(true);
    expect(looksLikeEnglishContext("for ", true)).toBe(false);
    expect(looksLikeEnglishContext("let ", true)).toBe(false);
    expect(looksLikeEnglishContext("and that ", false)).toBe(true);
    expect(looksLikeEnglishContext("hola mundo ", false)).toBe(false);
  });
});

describe("resolveAutoCorrect", () => {
  it("combina corrección segura y mayúscula al inicio de oración", () => {
    expect(resolveAutoCorrect({
      word: "tambien",
      beforeWord: "",
      separator: " ",
      allowBlockStart: true,
    })).toEqual({ replacement: "También", wordKey: "tambien" });

    expect(resolveAutoCorrect({
      word: "tambien",
      beforeWord: "",
      separator: " ",
      allowBlockStart: false,
    })).toEqual({ replacement: "también", wordKey: "tambien" });

    expect(resolveAutoCorrect({
      word: "teh",
      beforeWord: "Hola. ",
      separator: " ",
      allowBlockStart: false,
    })).toEqual({ replacement: "The", wordKey: "teh" });
  });

  it("respeta palabras suprimidas y contexto técnico", () => {
    expect(resolveAutoCorrect({
      word: "tambien",
      beforeWord: "creo que ",
      separator: " ",
      allowBlockStart: true,
      isSuppressed: (w) => w === "tambien",
    })).toBeUndefined();

    expect(resolveAutoCorrect({
      word: "tambien",
      beforeWord: "--",
      separator: " ",
      allowBlockStart: true,
    })).toBeUndefined();
  });
});

describe("replacementFor (spec 018 RF-9)", () => {
  it.each([
    ["Cassa", "cassa", "casa", "Casa"],
    ["CASSA", "cassa", "casa", "CASA"],
    ["cassa", "Cassa", "Casa", "casa"],
    ["CASSA", "Cassa", "Casa", "CASA"],
    ["Problemma", "PROBLEMMA", "PROBLEMA", "Problema"],
    ["cassa", "cassa", "Casa", "Casa"], // la seleccionada, tal como se escribió
    ["githubb", "Githubb", "GitHub", "GitHub"],
    ["nuevayork", "Nuevayork", "Nueva York", "Nueva York"],
    ["¿Que", "¿que", "¿qué", "¿Qué"],
  ])("«%s», al cambiar «%s» por «%s», queda «%s»", (occurrence, word, replacement, expected) => {
    expect(replacementFor(occurrence, word, replacement)).toBe(expected);
  });
});

describe("safeFixForFinding", () => {
  it("reutiliza el catálogo seguro y excluye dudas, inglés permitido y hallazgos sin error", () => {
    expect(safeFixForFinding({ text: "tambien", kind: "spelling", isError: true })).toBe("también");
    expect(safeFixForFinding({ text: "teh", kind: "spelling", isError: true })).toBe("the");
    expect(safeFixForFinding({ text: "tambien", kind: "doubt", isError: true })).toBeUndefined();
    expect(safeFixForFinding({ text: "deploy", kind: "english", isError: false })).toBeUndefined();
    expect(safeFixForFinding({ text: "tambien", kind: "spelling", isError: false })).toBeUndefined();
  });
});
