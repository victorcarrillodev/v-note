import { describe, expect, it } from "vitest";
import { contrastRatio } from "@vnote/shared/design";
import { DARK_BG, LIGHT_BG, MIN_CONTRAST, PALETTE_COLORS, ensureContrast, ramp, seriesColor } from "./palette";
import { defaultStyle } from "./spec";

describe("paletas (T-014, T-015)", () => {
  for (const [id, colors] of Object.entries(PALETTE_COLORS)) {
    it(`${id}: ≥3:1 contra fondo claro y oscuro (RF-8.4) y sin repetidos`, () => {
      for (const c of colors) { expect(contrastRatio(c, LIGHT_BG), c).toBeGreaterThanOrEqual(MIN_CONTRAST); expect(contrastRatio(c, DARK_BG), c).toBeGreaterThanOrEqual(MIN_CONTRAST); }
      expect(new Set(colors).size).toBe(colors.length);
    });
  }
  it("repite la paleta con variante y respeta el color manual", () => {
    const st = { ...defaultStyle(), colors: { Ventas: "#123456" } };
    expect(seriesColor(st, "x", 0)).toEqual({ color: PALETTE_COLORS.safe[0], variant: 0 });
    expect(seriesColor(st, "x", 9)).toEqual({ color: PALETTE_COLORS.safe[1], variant: 1 });
    expect(seriesColor(st, "Ventas", 3).color).toBe("#123456");
  });
  it("ensureContrast corrige un color débil y no toca uno bueno", () => {
    expect(ensureContrast("#FFFF00", LIGHT_BG)).not.toBe("#FFFF00");
    expect(contrastRatio(ensureContrast("#FFFF00", LIGHT_BG), LIGHT_BG)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(ensureContrast("#0072B2", LIGHT_BG)).toBe("#0072B2");
    expect(contrastRatio(ensureContrast("#222222", DARK_BG), DARK_BG)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });
  it("ramp interpola extremos", () => { expect(ramp(["#000000", "#FFFFFF"], 0)).toBe("#000000"); expect(ramp(["#000000", "#FFFFFF"], 1)).toBe("#ffffff"); });
});
