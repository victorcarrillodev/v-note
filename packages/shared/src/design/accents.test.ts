import { describe, expect, it } from "vitest";
import {
  ACCENT_COLUMNS,
  ACCENT_PALETTE_SIZE,
  GRADIENT_ACCENTS,
  PASTEL_ACCENTS,
  VIVID_ACCENTS,
  accentOnColor,
  accentStops,
  accentSwatch,
  customAccentVars,
  isHexColor,
  onColor,
  parseCustomAccent,
} from "./accents";

describe("catálogo compartido de acentos (3×66)", () => {
  it("cada paleta tiene 66 entradas válidas y sin duplicados", () => {
    expect(ACCENT_PALETTE_SIZE).toBe(66);
    expect(ACCENT_COLUMNS).toBe(11);
    for (const list of [VIVID_ACCENTS, PASTEL_ACCENTS, GRADIENT_ACCENTS]) {
      expect(list).toHaveLength(66);
      expect(new Set(list).size).toBe(66);
      for (const c of list) expect(parseCustomAccent(c)).toBe(c);
    }
  });

  it("parsea y normaliza colores sólidos y degradados", () => {
    expect(isHexColor("#AABBCC")).toBe(true);
    expect(isHexColor("#abc")).toBe(false);
    expect(parseCustomAccent("#AA00BB")).toBe("#aa00bb");
    expect(parseCustomAccent("#112233~#445566")).toBe("#112233~#445566");
    expect(parseCustomAccent("#112233~#445566~#778899")).toBeUndefined();
    expect(accentStops("#112233~#445566")).toEqual(["#112233", "#445566"]);
  });

  it("calcula texto legible y variables CSS", () => {
    expect(onColor("#ffffff")).toBe("#000000");
    expect(onColor("#000000")).toBe("#ffffff");
    expect(["#000000", "#ffffff"]).toContain(accentOnColor(GRADIENT_ACCENTS[0]!));
    expect(customAccentVars("#112233")["--c-accent"]).toBe("#112233");
    expect(customAccentVars("#112233~#445566")["--c-accent-fill"]).toBe("linear-gradient(90deg, #112233, #445566)");
    expect(accentSwatch("#112233")).toBe("#112233");
    expect(accentSwatch("#112233~#445566")).toBe("linear-gradient(135deg, #112233, #445566)");
  });
});
