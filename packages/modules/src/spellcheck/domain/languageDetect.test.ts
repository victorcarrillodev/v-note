import { describe, it, expect } from "vitest";
import { detectFragments } from "./languageDetect";

describe("detectFragments", () => {
  it("mantiene español en oraciones con préstamos técnicos y Spanglish", () => {
    const text = "Hice el deploy del backend en docker.";
    const [f] = detectFragments(text, "es");
    expect(f?.lang).toBe("es");
    expect(f?.text).toBe(text);
  });

  it("detecta oraciones en inglés aunque el idioma por defecto sea español", () => {
    const text = "This function returns the user token when valid.";
    const [f] = detectFragments(text, "es");
    expect(f?.lang).toBe("en");
  });

  it("clasifica un párrafo bilingüe por oración manteniendo posiciones exactas", () => {
    const text = "Revisa la configuración del servidor. This endpoint returns an invalid value.";
    const frags = detectFragments(text, "es");
    expect(frags).toHaveLength(2);
    expect(frags[0]?.lang).toBe("es");
    expect(frags[1]?.lang).toBe("en");
    for (const f of frags) expect(text.slice(f.start, f.end)).toBe(f.text);
  });

  it("funciona con comentarios/cadenas multilínea y no corta en abreviaturas", () => {
    const text = "Usa p. ej. caché local.\nCheck if the user has permissions.";
    const frags = detectFragments(text, "es");
    expect(frags).toHaveLength(2);
    expect(frags[0]?.lang).toBe("es");
    expect(frags[1]?.lang).toBe("en");
  });
});
