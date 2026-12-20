import { describe, expect, it } from "vitest";
import { parseDiagram } from "@vnote/modules/content";
import { canConvertMermaidToCanvas, diagramToMermaid, mermaidToDiagram } from "./mermaidConvert";
import { mermaidTemplate } from "./mermaidCatalog";

const parse = (code: string) => { const d = mermaidToDiagram(code); expect(d, code).not.toBeNull(); return d!; };
const byText = (d: ReturnType<typeof parse>, t: string) => d.nodes.find((n) => n.text === t)!;

describe("conversión Mermaid ↔ lienzo (spec 017, T-013)", () => {
  it("solo convierte flujo, estados, clases y ER", () => {
    for (const k of ["flowchart", "state", "class", "er"] as const) expect(canConvertMermaidToCanvas(mermaidTemplate(k, "es-MX")), k).toBe(true);
    for (const k of ["sequence", "gantt", "sankey"] as const) expect(canConvertMermaidToCanvas(mermaidTemplate(k, "es-MX")), k).toBe(false);
    expect(mermaidToDiagram(mermaidTemplate("sequence", "es-MX"))).toBeNull();
    expect(mermaidToDiagram("flowchart TD")).toBeNull();
  });

  it("flujo: figuras por sintaxis, cadenas, etiquetas y orden por capas; content lo acepta como diagrama", () => {
    const d = parse('flowchart TD\n  A([Inicio]) --> B{¿Ok?}\n  B -- Sí --> C[/Leer/]\n  B -->|No| D[(BD)] --> E((Fin))\n  C -.-> E');
    expect(byText(d, "Inicio").shape).toBe("terminator");
    expect(byText(d, "¿Ok?").shape).toBe("decision");
    expect(byText(d, "Leer").shape).toBe("io");
    expect(byText(d, "BD").shape).toBe("cylinder");
    expect(byText(d, "Fin").shape).toBe("circle");
    expect(d.edges.map((e) => e.label)).toEqual(["", "Sí", "No", "", ""]);
    expect(d.edges[4]!.style).toEqual({ dash: "dashed" });
    expect(byText(d, "Inicio").y).toBeLessThan(byText(d, "¿Ok?").y);
    const r = parseDiagram(JSON.stringify(d));
    expect(r.ok && r.value.nodes).toHaveLength(5);
  });

  it("estados: [*] como inicio y fin, alias y etiquetas", () => {
    const d = parse('stateDiagram-v2\n  state "En espera" as W\n  [*] --> W\n  W --> R : listo\n  R --> [*]');
    expect(d.nodes.map((n) => n.shape).sort()).toEqual(["final", "initial", "state", "state"]);
    expect(byText(d, "En espera")).toBeDefined();
    expect(d.edges.find((e) => e.label === "listo")).toBeDefined();
    expect(parseDiagram(JSON.stringify(d)).ok).toBe(true);
  });

  it("clases y ER: miembros, relaciones y puntas", () => {
    const c = parse("classDiagram\n  class Pila {\n    +tope: int\n    +push(x)\n  }\n  Lista : +n\n  Pila <|-- Lista\n  Pila *-- Nodo : contiene");
    expect(c.nodes.find((n) => n.text.startsWith("Pila"))!.text).toBe("Pila\n--\n+tope: int\n--\n+push(x)");
    const inherit = c.edges.find((e) => e.style?.endCap === "triangle")!;
    expect(c.nodes.find((n) => n.id === inherit.from.node)!.text.startsWith("Lista")).toBe(true);
    expect(c.edges.find((e) => e.style?.startCap === "diamond")!.label).toBe("contiene");
    const er = parse(mermaidTemplate("er", "es-MX"));
    expect(er.nodes.find((n) => n.text.startsWith("ALUMNO"))!.text).toBe("ALUMNO\nPK id: int\nnombre: string");
    expect(er.edges[0]!.style).toEqual({ startCap: "crowOne", endCap: "crowZeroMany" });
    expect(parseDiagram(JSON.stringify(er)).ok).toBe(true);
  });

  it("lienzo → Mermaid se puede volver a convertir sin perder nodos ni conexiones", () => {
    for (const k of ["flowchart", "state", "class", "er"] as const) {
      const d = parse(mermaidTemplate(k, "en"));
      const back = parse(diagramToMermaid(d));
      expect(back.nodes, k).toHaveLength(d.nodes.length);
      expect(back.edges, k).toHaveLength(d.edges.length);
    }
    expect(diagramToMermaid({ nodes: [{ id: "a", shape: "process", text: 'di "hola"\nya' }], edges: [] })).toBe('flowchart TD\n  n1["di #quot;hola#quot;<br/>ya"]');
  });
});
