import { describe, expect, it } from "vitest";
import { normalizeDiagramMeta, sanitizeDiagramMeta } from "./meta";

describe("DiagramMeta (Spec 017, T-004)", () => {
  it("limpia y valida título, pie, preset y esquema", () => {
    expect(sanitizeDiagramMeta(null)).toBeUndefined();
    expect(sanitizeDiagramMeta([])).toBeUndefined();
    expect(sanitizeDiagramMeta({ title: "  Flujo  ", caption: "Figura 1", look: "sketch", scheme: "accent:#3b82f6" })).toEqual({
      title: "Flujo",
      caption: "Figura 1",
      look: "sketch",
      scheme: "accent:#3b82f6",
    });
    expect(sanitizeDiagramMeta({ title: "   ", look: "invalid", scheme: "accent:bad" })).toBeUndefined();
  });

  it("omite valores por defecto al normalizar para serialización compacta", () => {
    expect(normalizeDiagramMeta({ look: "clean", scheme: "semantic" })).toBeUndefined();
    expect(normalizeDiagramMeta({ title: "Arquitectura", look: "clean", scheme: "mono" as never })).toEqual({
      title: "Arquitectura",
    });
    expect(normalizeDiagramMeta({ look: "mono", scheme: "pastel" })).toEqual({
      look: "mono",
      scheme: "pastel",
    });
  });
});
