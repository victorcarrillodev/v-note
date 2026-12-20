import { describe, expect, it } from "vitest";
import { alignNodes, computeSmartGuides, distributeNodes } from "./smartGuides";

describe("smartGuides, alineación y distribución (Spec 017, T-009)", () => {
  it("detecta y ajusta alineación por centro y borde dentro del umbral", () => {
    const res = computeSmartGuides(
      { x: 103, y: 204, w: 100, h: 60 },
      [{ id: "a", x: 100, y: 0, w: 100, h: 60 }, { id: "b", x: 400, y: 200, w: 100, h: 60 }],
      6,
    );
    expect(res.x).toBe(100);
    expect(res.y).toBe(200);
    expect(res.guides).toHaveLength(2);
  });

  it("alinea y distribuye nodos seleccionados", () => {
    const d = {
      nodes: [
        { id: "a", x: 0, y: 10, w: 100, h: 50 },
        { id: "b", x: 80, y: 40, w: 100, h: 50 },
        { id: "c", x: 400, y: 20, w: 100, h: 50 },
      ],
    };
    const aligned = alignNodes(d, ["a", "b", "c"], "top");
    expect(aligned.nodes.every((n) => n.y === 10)).toBe(true);

    const dist = distributeNodes(aligned, ["a", "b", "c"], "horizontal");
    expect(dist.nodes.map((n) => n.x)).toEqual([0, 200, 400]);
  });
});
