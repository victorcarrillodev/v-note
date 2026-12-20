import { describe, expect, it } from "vitest";
import { MERMAID_TOKEN_VARS, buildMermaidInitConfig, normalizeMermaidSvg, type MermaidTokens } from "./mermaidTheme";

const tokens: MermaidTokens = { canvas: "#fff", card: "#fafafa", text: "#111", muted: "#666", border: "#ddd", accent: "#06c", font: "Inter", mono: "Fira Code", sketch: "Indie Flower" };

describe("tema de Mermaid (spec 017, T-012)", () => {
  it("usa el tema base con las variables de los tokens y nivel estricto", () => {
    const c = buildMermaidInitConfig(tokens, { dark: true });
    expect(c).toMatchObject({ theme: "base", securityLevel: "strict", darkMode: true, fontFamily: "Inter" });
    expect(c.themeVariables).toMatchObject({ primaryColor: "#fafafa", primaryTextColor: "#111", lineColor: "#666", background: "#fff" });
    expect(Object.values(MERMAID_TOKEN_VARS).every((v) => v.startsWith("--"))).toBe(true);
  });

  it("cada aspecto cambia la tipografía; boceto activa el trazo a mano", () => {
    expect(buildMermaidInitConfig(tokens, { look: "mono" }).fontFamily).toBe("Fira Code");
    const sketch = buildMermaidInitConfig(tokens, { look: "sketch" });
    expect(sketch.fontFamily).toBe("Indie Flower");
    expect(sketch).toHaveProperty("look", "handDrawn");
    expect(buildMermaidInitConfig(tokens)).not.toHaveProperty("look");
    expect(buildMermaidInitConfig(tokens, { htmlLabels: false }).flowchart.htmlLabels).toBe(false);
  });

  it("normaliza el SVG: quita el ancho fijo, redondea nodos y unifica el trazo", () => {
    const raw = '<svg id="m" width="100%" style="max-width: 300px;" viewBox="0 0 300 100"><rect class="basic label-container" x="0" y="0"/><rect class="other" rx="2"/><path stroke-width="2px"/><g style="stroke-width: 3px"/></svg>';
    const out = normalizeMermaidSvg(raw);
    expect(out).toContain('viewBox="0 0 300 100"');
    expect(out).not.toContain("width=\"100%\"");
    expect(out).not.toContain("max-width");
    expect(out).toContain('<rect rx="8" ry="8" class="basic label-container"');
    expect(out).toContain('<rect class="other" rx="2"/>');
    expect(out).toContain('stroke-width="1.5"');
    expect(out).toContain("stroke-width:1.5px");
  });
});
