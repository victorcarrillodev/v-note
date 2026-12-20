import { describe, expect, it } from "vitest";
import { autoLayoutDiagram } from "./autoLayout";

describe("autoLayoutDiagram (Spec 017, T-010)", () => {
  it("ordena en capas verticales TB sin solapamientos y asigna anclajes s→n", () => {
    const out = autoLayoutDiagram(
      {
        nodes: [
          { id: "c", shape: "process", x: 0, y: 0, w: 120, h: 60 },
          { id: "a", shape: "terminator", x: 500, y: 400, w: 120, h: 50 },
          { id: "b", shape: "decision", x: 10, y: 10, w: 120, h: 70 },
        ],
        edges: [
          { id: "e1", from: { node: "a", anchor: "e" }, to: { node: "b", anchor: "w" }, waypoints: [{ x: 1, y: 1 }], curvature: 0.4, points: [{ x: 2, y: 2 }] },
          { id: "e2", from: { node: "b", anchor: "e" }, to: { node: "c", anchor: "w" } },
        ],
      },
      { direction: "TB" },
    );
    const byId = new Map(out.nodes.map((n) => [n.id, n]));
    expect(byId.get("a")!.y).toBeLessThan(byId.get("b")!.y);
    expect(byId.get("b")!.y).toBeLessThan(byId.get("c")!.y);
    expect(out.edges[0]!.from).toEqual({ node: "a", anchor: "s" });
    expect(out.edges[0]!.to).toEqual({ node: "b", anchor: "n" });
    expect(out.edges[0]).not.toHaveProperty("waypoints");
    expect(out.edges[0]).not.toHaveProperty("curvature");
    expect(out.edges[0]).not.toHaveProperty("points");
  });

  it("tolera ciclos, grafos vacíos y reajusta contenedores", () => {
    const out = autoLayoutDiagram(
      {
        nodes: [
          { id: "g", shape: "container", x: 0, y: 0, w: 50, h: 50 },
          { id: "a", shape: "state", x: 0, y: 0, w: 100, h: 50, parentId: "g" },
          { id: "b", shape: "state", x: 0, y: 0, w: 100, h: 50, parentId: "g" },
        ],
        edges: [
          { id: "e1", from: { node: "a", anchor: "e" }, to: { node: "b", anchor: "w" } },
          { id: "e2", from: { node: "b", anchor: "w" }, to: { node: "a", anchor: "e" } },
        ],
      },
      { direction: "LR" },
    );
    const g = out.nodes.find((n) => n.id === "g")!;
    expect(g.w).toBeGreaterThan(200);
    expect(autoLayoutDiagram({ nodes: [], edges: [] }).nodes).toEqual([]);
  });
});
