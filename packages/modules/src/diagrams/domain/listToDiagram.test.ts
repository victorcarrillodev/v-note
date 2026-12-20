import { describe, expect, it } from "vitest";
import { parseDiagram } from "@vnote/modules/content";
import { outlineToFlowDiagram, outlineToTree, parseOutline } from "./listToDiagram";

const shape = (n: { text: string; children: unknown[] }): unknown => ({ [n.text]: (n.children as { text: string; children: unknown[] }[]).map(shape) });

describe("lista a diagrama (spec 017, T-014)", () => {
  it("lee viñetas, números, casillas y sangrías con espacios o tabuladores", () => {
    expect(parseOutline("- Redes\n  1. TCP\n  2) UDP\n\t\t- [x] puertos\n* Seguridad")).toEqual([
      { depth: 0, text: "Redes" }, { depth: 1, text: "TCP" }, { depth: 1, text: "UDP" }, { depth: 2, text: "puertos" }, { depth: 0, text: "Seguridad" },
    ]);
    expect(parseOutline("- a\n        - b")).toEqual([{ depth: 0, text: "a" }, { depth: 1, text: "b" }]);
  });

  it("un solo elemento de primer nivel es la raíz; varios cuelgan de la raíz indicada", () => {
    expect(shape(outlineToTree("- SO\n  - Procesos\n    - Hilos\n  - Memoria", "Tema")!.root)).toEqual({ SO: [{ Procesos: [{ Hilos: [] }] }, { Memoria: [] }] });
    const t = outlineToTree("1. Uno\n2. Dos", "Tema")!;
    expect(shape(t.root)).toEqual({ Tema: [{ Uno: [] }, { Dos: [] }] });
    expect(t.root.id).toBe("root");
    expect(new Set([t.root.id, ...t.root.children.map((c) => c.id)]).size).toBe(3);
    expect(outlineToTree("  \n", "Tema")).toBeNull();
  });

  it("flujo lineal en orden, con terminadores en los extremos, y válido para content", () => {
    const d = outlineToFlowDiagram("1. Leer\n2. Resumir\n3. Repasar")!;
    expect(d.nodes.map((n) => [n.text, n.shape])).toEqual([["Leer", "terminator"], ["Resumir", "process"], ["Repasar", "terminator"]]);
    expect(d.edges.map((e) => [e.from.node, e.to.node])).toEqual([["f1", "f2"], ["f2", "f3"]]);
    expect(d.nodes[0]!.y).toBeLessThan(d.nodes[2]!.y);
    expect(outlineToFlowDiagram("- solo")!.nodes[0]!.shape).toBe("process");
    expect(parseDiagram(JSON.stringify(d)).ok).toBe(true);
    expect(outlineToFlowDiagram("")).toBeNull();
  });
});
