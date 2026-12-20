import { describe, it, expect } from "vitest";
import { ABBREVIATIONS, capitalizeSentenceStart, shouldCapitalizeAt } from "./sentenceStart";

describe("shouldCapitalizeAt", () => {
  it("exige mayúscula al inicio de párrafo y tras puntuación de cierre", () => {
    expect(shouldCapitalizeAt("", true)).toBe(true);
    expect(shouldCapitalizeAt("   ", true)).toBe(true);
    expect(shouldCapitalizeAt("¿", true)).toBe(true);
    expect(shouldCapitalizeAt("¡", true)).toBe(true);
    expect(shouldCapitalizeAt("Hola. ", false)).toBe(true);
    expect(shouldCapitalizeAt("¡Hola! ", false)).toBe(true);
    expect(shouldCapitalizeAt("¿Cómo? ", false)).toBe(true);
    expect(shouldCapitalizeAt("Hola. ¿", false)).toBe(true);
    expect(shouldCapitalizeAt('Dijo "hola". ', false)).toBe(true);
  });

  it("no exige mayúscula al inicio de listas, títulos o tablas", () => {
    expect(shouldCapitalizeAt("", false)).toBe(false);
    expect(shouldCapitalizeAt("  ", false)).toBe(false);
    expect(shouldCapitalizeAt("¿", false)).toBe(false);
    expect(shouldCapitalizeAt("- ", true)).toBe(false);
    expect(shouldCapitalizeAt("* ", true)).toBe(false);
  });

  it("omite abreviaturas, puntos suspensivos, versiones y rutas", () => {
    expect(ABBREVIATIONS.has("etc")).toBe(true);
    expect(shouldCapitalizeAt("Perros, gatos, etc. ", false)).toBe(false);
    expect(shouldCapitalizeAt("Usa p. ej. ", false)).toBe(false);
    expect(shouldCapitalizeAt("El Dr. ", false)).toBe(false);
    expect(shouldCapitalizeAt("Son aprox. ", false)).toBe(false);
    expect(shouldCapitalizeAt("Espera... ", false)).toBe(false);
    expect(shouldCapitalizeAt("Espera… ", false)).toBe(false);
    expect(shouldCapitalizeAt("Versión v2. ", false)).toBe(false);
    expect(shouldCapitalizeAt("Visita https://a.b. ", false)).toBe(false);
    expect(shouldCapitalizeAt("Mira /etc/hosts. ", false)).toBe(false);
  });
});

describe("capitalizeSentenceStart", () => {
  it("capitaliza la primera palabra de párrafo y tras punto", () => {
    expect(capitalizeSentenceStart("hola", "", true, " ")).toBe("Hola");
    expect(capitalizeSentenceStart("mundo", "Hola. ", false, " ")).toBe("Mundo");
    expect(capitalizeSentenceStart("qué", "¿", true, " ")).toBe("Qué");
    expect(capitalizeSentenceStart("y", "Hola. ", false, " ")).toBe("Y");
  });

  it("respeta excepciones técnicas, extensiones, abreviaturas y variables de 1 letra", () => {
    expect(capitalizeSentenceStart("hola", "", false, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("app", "", true, ".")).toBeUndefined();
    expect(capitalizeSentenceStart("index", "Hola. ", false, ".")).toBeUndefined();
    expect(capitalizeSentenceStart("etc", "Perros, ", false, ".")).toBeUndefined();
    expect(capitalizeSentenceStart("mundo", "etc. ", false, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("mundo", "Dr. ", false, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("mundo", "p. ej. ", false, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("mundo", "Espera... ", false, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("etc", "/", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("hosts", "/etc/", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("tsx", ".", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("camelCase", "", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("iPhone", "", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("snake_case", "", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("v2", "", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("x", "", true, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("n", "Hola. ", false, " ")).toBeUndefined();
    expect(capitalizeSentenceStart("a", "", true, ")")).toBeUndefined();
    expect(capitalizeSentenceStart("Hola", "", true, " ")).toBeUndefined();
  });
});
