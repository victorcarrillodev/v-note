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
  stickySurface,
  type CustomAccent,
} from "./accents";

function relLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relLuminance(fgHex);
  const l2 = relLuminance(bgHex);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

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

  it("accentOnColor elige el texto de mayor contraste sobre el peor extremo de un degradado (RF-87)", () => {
    for (const gradient of GRADIENT_ACCENTS) {
      const stops = accentStops(gradient).filter((s): s is string => Boolean(s));
      const chosen = accentOnColor(gradient);
      const other = chosen === "#000000" ? "#ffffff" : "#000000";
      const minChosen = Math.min(...stops.map((s) => contrastRatio(chosen, s)));
      const minOther = Math.min(...stops.map((s) => contrastRatio(other, s)));
      expect(minChosen, `fallo de contraste en degradado ${gradient}`).toBeGreaterThanOrEqual(minOther);
    }
  });

  it("stickySurface garantiza contraste AA (>= 4.5) en todas las 66×3 paletas y degradado extremo en fill y panel (RF-87, RF-93)", () => {
    const allAccents: CustomAccent[] = [
      ...VIVID_ACCENTS,
      ...PASTEL_ACCENTS,
      ...GRADIENT_ACCENTS,
      "#000000~#ffffff",
    ];

    for (const accent of allAccents) {
      const stops = accentStops(accent).filter((s): s is string => Boolean(s));

      const fill = stickySurface(accent, "fill");
      for (const stop of stops) {
        expect(
          contrastRatio(fill.textColor, stop),
          `fill: contraste insuficiente para ${accent} sobre ${stop}`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      const panel = stickySurface(accent, "panel");
      const panelBg = (panel as { panelBg?: string }).panelBg ?? "#ffffff";
      expect(
        contrastRatio(panel.textColor, panelBg),
        `panel: contraste insuficiente para ${accent} sobre ${panelBg}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
