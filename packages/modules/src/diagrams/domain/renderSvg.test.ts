import { describe, expect, it } from "vitest";
import { v3ShapeSvg } from "./renderSvg";

const V3 = ["entity", "cylinder", "cloud", "doc", "hexagon", "queue", "doubleCircle", "memoryCell", "freeText", "circle", "pyramidLevel", "brace", "container", "server", "firewall", "router", "laptop", "mobile", "person", "globe", "disk", "loadBalancer", "api", "cache", "lock", "gear", "mail", "package", "monitor"];
const box = { x: 10, y: 20, w: 120, h: 60 };

describe("contornos SVG de v3 (spec 017, T-015)", () => {
  it("dibuja las figuras nuevas (v3 e infraestructura) con marcado válido y deja las de v2 a quien llama", () => {
    for (const s of V3) {
      const svg = v3ShapeSvg(s, box, 'fill="#fff" stroke="#000"', "#000");
      expect(svg, s).not.toBeNull();
      if (s !== "freeText") expect(svg, s).toMatch(/^<(rect|path|polygon|ellipse|circle)\b/);
      expect(svg, s).not.toMatch(/NaN|undefined/);
      expect((svg!.match(/</g) ?? []).length, `${s}: cada elemento se cierra solo`).toBe((svg!.match(/\/>/g) ?? []).length);
    }
    expect(v3ShapeSvg("freeText", box, "", "#000")).toBe("");
    for (const s of ["process", "decision", "class"]) expect(v3ShapeSvg(s, box, "", "#000")).toBeNull();
  });

  it("la tabla ER separa la cabecera y el contenedor es translúcido y discontinuo", () => {
    expect(v3ShapeSvg("entity", box, "", "#000")).toContain('<line x1="10" y1="50"');
    expect(v3ShapeSvg("container", box, 'fill="#abc"', "#000")).toMatch(/fill-opacity="0.12".*stroke-dasharray/);
  });
});
