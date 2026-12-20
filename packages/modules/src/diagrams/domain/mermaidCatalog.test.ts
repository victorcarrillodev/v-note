import { describe, expect, it } from "vitest";
import { MERMAID_KINDS, detectMermaidKind, mermaidSnippets, mermaidTemplate } from "./mermaidCatalog";

describe("catálogo Mermaid (spec 017, T-011)", () => {
  it("tiene las 12 familias de RF-12", () => {
    expect(MERMAID_KINDS).toHaveLength(12);
  });

  it("cada plantilla, en los dos idiomas, se reconoce como su propia familia y trae fragmentos", () => {
    for (const k of MERMAID_KINDS) {
      for (const lang of ["es-MX", "en"] as const) expect(detectMermaidKind(mermaidTemplate(k, lang)), `${k}/${lang}`).toBe(k);
      expect(mermaidTemplate(k, "es-MX")).not.toBe(mermaidTemplate(k, "en"));
      expect(mermaidSnippets(k).length).toBeGreaterThan(0);
    }
  });

  it("detecta por cabecera saltando vacíos, comentarios y configuración, y acepta alias", () => {
    expect(detectMermaidKind("\n%% nota\ngraph LR\n A-->B")).toBe("flowchart");
    expect(detectMermaidKind("---\ntitle: X\n---\nstateDiagram\n [*]-->A")).toBe("state");
    expect(detectMermaidKind("sankey\n\nA,B,1")).toBe("sankey");
    expect(detectMermaidKind("erDiagram{")).toBe("er");
  });

  it("devuelve null con código vacío, desconocido o configuración sin cerrar", () => {
    expect(detectMermaidKind("")).toBeNull();
    expect(detectMermaidKind("pie title X")).toBeNull();
    expect(detectMermaidKind("toString")).toBeNull();
    expect(detectMermaidKind("---\ntitle: X\ngraph TD")).toBeNull();
  });
});
