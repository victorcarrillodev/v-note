import { describe, expect, it } from "vitest";
import {
  DIAGRAM_VERSION,
  SHAPES,
  addNode,
  emptyDiagram,
  morphNodeShape,
  parseDiagram,
  semanticRoleOfShape,
  serializeDiagram,
  setDiagramMeta,
  setNodeStyle,
} from "./diagram";

describe("Diagrama v3: nuevas figuras, meta, tipografía y morph (Spec 017, T-006)", () => {
  it("mantiene version 2 para diagramas clásicos y sube a 3 con funciones nuevas", () => {
    const v2 = addNode(emptyDiagram(), { shape: "process", x: 0, y: 0, text: "Paso" }).diagram;
    expect(JSON.parse(serializeDiagram(v2)).version).toBe(2);

    const v3 = setDiagramMeta(v2, { title: "Proceso principal", look: "sketch", scheme: "accent:#2563eb" });
    expect(JSON.parse(serializeDiagram(v3)).version).toBe(DIAGRAM_VERSION);
    expect(DIAGRAM_VERSION).toBe(3);

    const parsed = parseDiagram(serializeDiagram(v3));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.meta).toEqual({ title: "Proceso principal", look: "sketch", scheme: "accent:#2563eb" });
    }
  });

  it("incluye las 13 figuras nuevas y asigna rol semántico", () => {
    for (const s of ["entity", "cylinder", "cloud", "doc", "hexagon", "queue", "doubleCircle", "memoryCell", "freeText", "circle", "pyramidLevel", "brace", "container"] as const) {
      expect(SHAPES).toContain(s);
      expect(semanticRoleOfShape(s)).toBeTruthy();
    }
    expect(semanticRoleOfShape("entity")).toBe("entity");
    expect(semanticRoleOfShape("doubleCircle")).toBe("end");
    expect(semanticRoleOfShape("container")).toBe("container");
  });

  it("morphNodeShape cambia figura conservando texto, estilo y enlaces", () => {
    const added = addNode(emptyDiagram(), { shape: "process", x: 10, y: 20, text: "Usuarios" });
    let d = setNodeStyle(added.diagram, [added.node.id], { fontSize: "lg", textAlign: "left" });
    d = morphNodeShape(d, [added.node.id], "cylinder");
    expect(d.nodes[0]).toMatchObject({ id: added.node.id, shape: "cylinder", text: "Usuarios" });
    expect(d.nodes[0]!.style.fontSize).toBe("lg");
    expect(d.nodes[0]!.style.textAlign).toBe("left");
  });
});
