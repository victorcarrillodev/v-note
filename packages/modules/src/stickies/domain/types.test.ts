import { describe, it, expect } from "vitest";
import { boardViewModeOf, normalizeTags, stickyColorOf } from "./types";

describe("stickies/domain/types", () => {
  it("normaliza colores válidos y cae a yellow si es inválido", () => {
    expect(stickyColorOf("blue")).toBe("blue");
    expect(stickyColorOf("pink")).toBe("pink");
    expect(stickyColorOf("neon")).toBe("yellow");
    expect(stickyColorOf(null)).toBe("yellow");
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
