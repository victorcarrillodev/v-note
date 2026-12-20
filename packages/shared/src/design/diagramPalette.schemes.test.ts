import { describe, expect, it } from "vitest";
import { GRADIENT_ACCENTS, PASTEL_ACCENTS, VIVID_ACCENTS } from "./accents";
import {
  DIAGRAM_LOOKS,
  DIAGRAM_SCHEME_PRESETS,
  DIAGRAM_SEMANTIC_ROLES,
  isDiagramColorScheme,
  isDiagramLook,
  resolveSchemeNodeColors,
} from "./diagramPalette";

describe("esquemas de color y presets de diagramas (Spec 017, T-003)", () => {
  it("valida presets de aspecto y esquemas", () => {
    for (const look of DIAGRAM_LOOKS) expect(isDiagramLook(look)).toBe(true);
    expect(isDiagramLook("watercolor")).toBe(false);
    for (const preset of DIAGRAM_SCHEME_PRESETS) expect(isDiagramColorScheme(preset)).toBe(true);
    expect(isDiagramColorScheme(`accent:${VIVID_ACCENTS[0]!}`)).toBe(true);
    expect(isDiagramColorScheme(`accent:${PASTEL_ACCENTS[10]!}`)).toBe(true);
    expect(isDiagramColorScheme(`accent:${GRADIENT_ACCENTS[20]!}`)).toBe(true);
    expect(isDiagramColorScheme("accent:invalid")).toBe(false);
  });

  it("resuelve colores para todos los roles semánticos en claro y oscuro", () => {
    for (const scheme of DIAGRAM_SCHEME_PRESETS) {
      for (const role of DIAGRAM_SEMANTIC_ROLES) {
        const light = resolveSchemeNodeColors(scheme, role, false);
        const dark = resolveSchemeNodeColors(scheme, role, true);
        expect(light.fill.length).toBeGreaterThan(0);
        expect(light.stroke.length).toBeGreaterThan(0);
        expect(dark.text.length).toBeGreaterThan(0);
      }
    }
  });

  it("genera tonos diferenciados a partir de los 3×66 acentos sólidos y degradados", () => {
    const solid = resolveSchemeNodeColors(`accent:${VIVID_ACCENTS[2]!}`, "process", false);
    const grad = resolveSchemeNodeColors(`accent:${GRADIENT_ACCENTS[4]!}`, "decision", true);
    expect(solid.fill).toMatch(/^#[0-9a-f]{6}$/);
    expect(solid.stroke).toMatch(/^#[0-9a-f]{6}$/);
    expect(["#000000", "#ffffff"]).toContain(solid.text);
    expect(grad.fill).toMatch(/^#[0-9a-f]{6}$/);
    expect(grad.stroke).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("usa pageAccent cuando el esquema es page-accent y hay color válido", () => {
    const withPage = resolveSchemeNodeColors("page-accent", "process", false, "#3b82f6");
    expect(withPage.fill).toMatch(/^#[0-9a-f]{6}$/);
    const fallback = resolveSchemeNodeColors("page-accent", "process", false);
    expect(fallback.stroke).toBe("var(--c-accent)");
  });
});
