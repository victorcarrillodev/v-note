import { describe, it, expect } from "vitest";
import { parseClass, classHeight, UML_RELATIONS, relationOf, UML_SHAPES } from "./uml";
import { addNode, connect, emptyDiagram, parseDiagram, serializeDiagram, setEdgeRelation, setNodeText } from "./diagram";
import { capShape, capInset } from "./caps";

const two = () => {
  const a = addNode(emptyDiagram(), { shape: "class", x: 0, y: 0, id: "a" });
  const b = addNode(a.diagram, { shape: "class", x: 300, y: 0, id: "b" });
  const r = connect(b.diagram, { node: "a", anchor: "e" }, { node: "b", anchor: "w" });
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe("clase UML", () => {
  it("sin separador, los métodos son las líneas con paréntesis", () => {
    expect(parseClass("«interface»\nPila\n+ tope: int\n+ push(x)")).toEqual({ header: ["«interface»", "Pila"], attributes: ["+ tope: int"], methods: ["+ push(x)"] });
  });
  it("con «--» manda el separador", () => {
    expect(parseClass("Evento\n--\nonClick: () => void\n--\nemit()")).toEqual({ header: ["Evento"], attributes: ["onClick: () => void"], methods: ["emit()"] });
  });
  it("el alto se ajusta al texto al crear y al editar", () => {
    const added = addNode(emptyDiagram(), { shape: "class", x: 0, y: 0, id: "a", text: "A\nx\ny\nf()" });
    expect(added.node.h).toBe(classHeight("A\nx\ny\nf()"));
    expect(setNodeText(added.diagram, "a", "A").nodes[0]!.h).toBe(classHeight("A"));
    expect(classHeight("A\nx\ny\nz")).toBeGreaterThan(classHeight("A"));
  });
});

describe("formas, puntas y relaciones UML", () => {
  it("todas las formas UML sobreviven a guardarse y leerse", () => {
    let d = emptyDiagram();
    for (const shape of UML_SHAPES) d = addNode(d, { shape, x: 0, y: 0 }).diagram;
    const r = parseDiagram(serializeDiagram(d));
    expect(r.ok && r.value.nodes.map((n) => n.shape)).toEqual([...UML_SHAPES]);
  });
  it("triángulo y rombo vacíos son huecos; la flecha abierta es una línea que no acorta el conector", () => {
    const tip = { x: 0, y: 0 }, dir = { x: 1, y: 0 };
    expect(capShape("triangle", tip, dir, 2)).toMatchObject({ kind: "polygon", hollow: true });
    expect(capShape("diamondOpen", tip, dir, 2)).toMatchObject({ kind: "polygon", hollow: true });
    expect(capShape("open", tip, dir, 2)).toMatchObject({ kind: "polyline" });
    expect(capInset("open", 2)).toBe(0);
    expect(capInset("triangle", 2)).toBeGreaterThan(0);
  });
  it.each(Object.keys(UML_RELATIONS) as (keyof typeof UML_RELATIONS)[])("la relación «%s» se aplica, se guarda y se reconoce", (rel) => {
    const { diagram, edge } = two();
    const r = parseDiagram(serializeDiagram(setEdgeRelation(diagram, [edge.id], rel)));
    expect(r.ok && relationOf(r.value.edges[0]!)).toBe(rel);
  });
  it("cambiar de «include» a herencia quita la etiqueta automática", () => {
    const { diagram, edge } = two();
    const d = setEdgeRelation(setEdgeRelation(diagram, [edge.id], "include"), [edge.id], "inheritance");
    expect(d.edges[0]!.label).toBe("");
  });
});
