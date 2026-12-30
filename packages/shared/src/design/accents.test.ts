import { describe, expect, it } from "vitest";
import {
  ACCENT_COLUMNS,
  ACCENT_PALETTE_SIZE,
  GRADIENT_ACCENTS,
  NEUTRAL_ACCENTS,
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
  stickySurfaceVars,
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

function compositeOver(color: string, bgHex: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  const m = color.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\)$/);
  if (!m) throw new Error(`Color no soportado en prueba: ${color}`);
  const rgb = [Number(m[1]), Number(m[2]), Number(m[3])];
  const alpha = Number(m[4]);
  return (
    "#" +
    [1, 3, 5]
      .map((offset, idx) => {
        const bg = parseInt(bgHex.slice(offset, offset + 2), 16);
        return Math.round(bg * (1 - alpha) + rgb[idx]! * alpha)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

describe("catálogo compartido de acentos (4×84)", () => {
  it("cada paleta tiene 84 entradas válidas y sin duplicados", () => {
    expect(ACCENT_PALETTE_SIZE).toBe(84);
    expect(ACCENT_COLUMNS).toBe(12);
    for (const list of [VIVID_ACCENTS, PASTEL_ACCENTS, GRADIENT_ACCENTS, NEUTRAL_ACCENTS]) {
      expect(list).toHaveLength(84);
      expect(new Set(list).size).toBe(84);
      for (const c of list) expect(parseCustomAccent(c)).toBe(c);
    }
    expect(NEUTRAL_ACCENTS).toContain("#ffffff");
    expect(NEUTRAL_ACCENTS).toContain("#000000");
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

  it("stickySurface garantiza contraste AA (>= 4.5) en todas las 84×4 paletas y degradado extremo en fill y panel (RF-87, RF-93)", () => {
    const allAccents: CustomAccent[] = [
      ...VIVID_ACCENTS,
      ...PASTEL_ACCENTS,
      ...GRADIENT_ACCENTS,
      ...NEUTRAL_ACCENTS,
      "#000000~#ffffff",
    ];

    for (const accent of allAccents) {
      const rawStops = accentStops(accent).filter((s): s is string => Boolean(s));
      const fill = stickySurface(accent, "fill");
      expect(fill.effectiveStops).toHaveLength(rawStops.length);

      const rawMinContrast = Math.min(...rawStops.map((s) => contrastRatio(fill.textColor, s)));
      const veilMatch = fill.background.match(
        /^linear-gradient\(rgba\((255,255,255|0,0,0),([0-9.]+)\), rgba\(\1,\2\)\), /,
      );
      if (rawMinContrast < 4.5) {
        expect(veilMatch, `fill: falta velo rgba en ${accent}`).not.toBeNull();
        const [, rgb, alphaStr] = veilMatch!;
        const alpha = Number(alphaStr);
        expect(rgb).toBe(fill.textColor === "#000000" ? "255,255,255" : "0,0,0");
        expect(alpha).toBeGreaterThan(0);
        const targetVal = rgb === "255,255,255" ? 255 : 0;
        const expectedStops = rawStops.map((hex) =>
          "#" +
          [1, 3, 5]
            .map((i) =>
              Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - alpha) + targetVal * alpha)
                .toString(16)
                .padStart(2, "0"),
            )
            .join(""),
        );
        expect(fill.effectiveStops, `fill: effectiveStops no coincide con el velo aplicado en ${accent}`).toEqual(expectedStops);
      } else {
        expect(veilMatch, `fill: velo innecesario en ${accent}`).toBeNull();
        expect(fill.effectiveStops).toEqual(rawStops);
      }

      for (const stop of fill.effectiveStops) {
        expect(
          contrastRatio(fill.textColor, stop),
          `fill: contraste insuficiente para ${accent} sobre ${stop}`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(compositeOver(fill.mutedColor, stop), stop),
          `fill: contraste muted insuficiente para ${accent} sobre ${stop}`,
        ).toBeGreaterThanOrEqual(4.5);

        const raisedStop = compositeOver(fill.raisedColor, stop);
        expect(
          contrastRatio(fill.textColor, raisedStop),
          `fill: contraste texto sobre raised insuficiente para ${accent}`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(compositeOver(fill.mutedColor, raisedStop), raisedStop),
          `fill: contraste muted sobre raised insuficiente para ${accent}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(fill.textColor, fill.cardColor)).toBeGreaterThanOrEqual(4.5);

      const fillVars = stickySurfaceVars(fill);
      expect(fillVars["--c-text"]).toBe(fill.textColor);
      expect(fillVars["--c-text-muted"]).toBe(fill.mutedColor);
      expect(fillVars["--c-raised"]).toBe(fill.raisedColor);
      expect(fillVars["--c-card"]).toBe(fill.cardColor);

      const panel = stickySurface(accent, "panel");
      const panelBg = panel.panelBg;
      expect(
        contrastRatio(panel.textColor, panelBg),
        `panel: contraste insuficiente para ${accent} sobre ${panelBg}`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(compositeOver(panel.mutedColor, panelBg), panelBg),
        `panel: contraste muted insuficiente para ${accent} sobre ${panelBg}`,
      ).toBeGreaterThanOrEqual(4.5);
      const panelRaised = compositeOver(panel.raisedColor, panelBg);
      expect(contrastRatio(panel.textColor, panelRaised)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(compositeOver(panel.mutedColor, panelRaised), panelRaised)).toBeGreaterThanOrEqual(4.5);

      const panelVars = stickySurfaceVars(panel);
      expect(panelVars["--c-text"]).toBe(panel.textColor);
      expect(panelVars["--c-text-muted"]).toBe(panel.mutedColor);
      expect(panelVars["--c-raised"]).toBe(panel.raisedColor);
      expect(panelVars["--c-card"]).toBe(panel.cardColor);
    }
  });
});
