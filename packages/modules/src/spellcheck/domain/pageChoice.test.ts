// T-18 (S4): la elección simple del selector de página (global / español / inglés / ambos).
import { describe, it, expect } from "vitest";
import { choiceOf, langsForChoice } from "./pageChoice";

describe("choiceOf", () => {
  it("sin override = global", () => expect(choiceOf(undefined)).toBe("global"));
  it("solo español, solo inglés o ambos", () => {
    expect(choiceOf(["es-ES"])).toBe("es");
    expect(choiceOf(["en-GB"])).toBe("en");
    expect(choiceOf(["es-MX", "en-US"])).toBe("both");
  });
});

describe("langsForChoice", () => {
  const global = ["es-ES", "en-GB"] as const;
  it("global = sin override", () => expect(langsForChoice("global", [...global])).toBeUndefined());
  it("usa la variante regional que ya eligió el usuario en el ajuste global", () => {
    expect(langsForChoice("es", [...global])).toEqual(["es-ES"]);
    expect(langsForChoice("en", [...global])).toEqual(["en-GB"]);
    expect(langsForChoice("both", [...global])).toEqual(["es-ES", "en-GB"]);
  });
  it("si el global no tiene ese idioma, cae a es-MX / en-US", () => {
    expect(langsForChoice("es", ["en-US"])).toEqual(["es-MX"]);
    expect(langsForChoice("en", ["es-MX"])).toEqual(["en-US"]);
    expect(langsForChoice("both", ["es-ES"])).toEqual(["es-ES", "en-US"]);
  });
});
