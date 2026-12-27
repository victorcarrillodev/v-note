import { describe, it, expect } from "vitest";
import { boardViewModeOf, DEFAULT_STICKY_COLOR, LEGACY_STICKY_COLORS, normalizeTags, stickyColorOf, stickyColorStyleOf } from "./types";

describe("stickies/domain/types", () => {
  it("normaliza colores hex, degradados, legados y cae a gris si es inválido (RF-89)", () => {
    expect(stickyColorOf("#AABBCC")).toBe("#aabbcc");
    expect(stickyColorOf("#112233~#445566")).toBe("#112233~#445566");
    expect(stickyColorOf("blue")).toBe(LEGACY_STICKY_COLORS.blue);
    expect(stickyColorOf("pink")).toBe(LEGACY_STICKY_COLORS.pink);
    expect(stickyColorOf("neon")).toBe(DEFAULT_STICKY_COLOR);
    expect(stickyColorOf(null)).toBe(DEFAULT_STICKY_COLOR);
  });

  it("normaliza estilo de color de nota", () => {
    expect(stickyColorStyleOf("panel")).toBe("panel");
    expect(stickyColorStyleOf("fill")).toBe("fill");
    expect(stickyColorStyleOf("otro")).toBe("fill");
  });

  it("normaliza modos de vista de tablero", () => {
    expect(boardViewModeOf("canvas")).toBe("canvas");
    expect(boardViewModeOf("grid")).toBe("grid");
    expect(boardViewModeOf("otro")).toBe("grid");
  });

  it("limpia y deduplica etiquetas sin distinguir mayúsculas", () => {
    expect(normalizeTags([" #Estudio ", "estudio", "", "  ", "#Sistemas", "SISTEMAS"])).toEqual(["Estudio", "Sistemas"]);
  });
});
