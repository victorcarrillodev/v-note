import { describe, expect, it } from "vitest";
import { bindNodeToContainingGroup, moveNodeWithChildren, nodesInsideContainer, type GroupableNode } from "./containers";

describe("contenedores / swimlanes (Spec 017, T-008)", () => {
  const base = (): { nodes: GroupableNode[] } => ({
    nodes: [
      { id: "g1", shape: "container", x: 0, y: 0, w: 300, h: 200 },
      { id: "n1", shape: "process", x: 40, y: 50, w: 120, h: 60 },
      { id: "n2", shape: "process", x: 400, y: 50, w: 120, h: 60 },
    ],
  });

  it("detecta nodos dentro de un contenedor y vincula/desvincula al mover", () => {
    const d = base();
    expect(nodesInsideContainer(d, "g1")).toEqual(["n1"]);
    const bound = bindNodeToContainingGroup(d, "n1");
    expect(bound.nodes.find((n) => n.id === "n1")?.parentId).toBe("g1");
    const movedOut = {
      ...bound,
      nodes: bound.nodes.map((n) => (n.id === "n1" ? { ...n, x: 500, y: 500 } : n)),
    };
    expect(bindNodeToContainingGroup(movedOut, "n1").nodes.find((n) => n.id === "n1")?.parentId).toBeUndefined();
  });

  it("mover un contenedor desplaza juntos sus nodos hijos sin mover nodos externos", () => {
    const d = moveNodeWithChildren(base(), "g1", 100, 50);
    expect(d.nodes.find((n) => n.id === "g1")).toMatchObject({ x: 100, y: 50 });
    expect(d.nodes.find((n) => n.id === "n1")).toMatchObject({ x: 140, y: 100 });
    expect(d.nodes.find((n) => n.id === "n2")).toMatchObject({ x: 400, y: 50 });
  });
});
