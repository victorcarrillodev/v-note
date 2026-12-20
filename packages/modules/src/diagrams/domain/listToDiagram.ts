// Lista a diagrama (spec 017, RF-21): una lista indentada o numerada pasa a árbol (mapa mental, sinóptico u organigrama)
// o a flujo lineal. TS puro; el árbol tiene la forma de `Tree` de content y el flujo es un diagrama v3 disperso.
import { autoLayoutDiagram } from "./autoLayout";
import type { SparseDiagram, SparseEdge, SparseNode } from "./mermaidConvert";

export type OutlineNode = { id: string; text: string; children: OutlineNode[] };
export type OutlineItem = { depth: number; text: string };

const MARKER = /^(?:[-*+•]|\d+[.)]|[a-zA-Z][.)])\s+(?:\[[ xX]\]\s+)?/;
const TAB = 4;

/** Elementos de la lista con su nivel relativo (sangría con espacios o tabuladores; viñetas, números y casillas fuera). */
export function parseOutline(text: string): OutlineItem[] {
  const raw = text.split(/\r?\n/).flatMap((line) => {
    const indent = /^[ \t]*/.exec(line)![0].replace(/\t/g, " ".repeat(TAB)).length;
    const body = line.trim().replace(MARKER, "").trim();
    return body ? [{ indent, text: body }] : [];
  });
  // Cada sangría distinta es un nivel; un salto mayor de uno se recorta para que no queden huecos.
  const stack: number[] = [];
  return raw.map(({ indent, text }) => {
    while (stack.length && stack.at(-1)! > indent) stack.pop();
    if (!stack.length || stack.at(-1)! < indent) stack.push(indent);
    return { depth: stack.length - 1, text };
  });
}

/** Árbol a partir de la lista; si hay varias ramas de primer nivel cuelgan de una raíz con `rootText`. `null` si la lista está vacía. */
export function outlineToTree(text: string, rootText: string): { root: OutlineNode } | null {
  const items = parseOutline(text);
  if (items.length === 0) return null;
  let n = 0;
  const node = (t: string): OutlineNode => ({ id: n === 0 ? (n++, "root") : `o${n++}`, text: t, children: [] });
  const tops = items.filter((i) => i.depth === 0).length;
  const root = node(tops === 1 ? items[0]!.text : rootText);
  const path: OutlineNode[] = [root];
  for (const [k, it] of items.entries()) {
    if (tops === 1 && k === 0) continue;
    const depth = tops === 1 ? it.depth : it.depth + 1;
    const child = node(it.text);
    path.length = Math.min(path.length, depth);
    path.at(-1)!.children.push(child);
    path.push(child);
  }
  return { root };
}

/** Flujo lineal: un paso por elemento en el orden de la lista, con inicio y fin como terminadores. `null` si está vacía. */
export function outlineToFlowDiagram(text: string, direction: "TB" | "LR" = "TB"): SparseDiagram | null {
  const items = parseOutline(text);
  if (items.length === 0) return null;
  const nodes: SparseNode[] = items.map((it, i) => {
    const end = i === 0 || i === items.length - 1;
    return { id: `f${i + 1}`, shape: end && items.length > 1 ? "terminator" : "process", x: 0, y: 0, w: 160, h: end ? 50 : 60, text: it.text };
  });
  const edges: SparseEdge[] = nodes.slice(1).map((n, i) => ({ id: `fc${i + 1}`, from: { node: nodes[i]!.id, anchor: "s" }, to: { node: n.id, anchor: "n" }, route: "orthogonal", label: "" }));
  const laid = autoLayoutDiagram({ nodes, edges }, { direction });
  return { version: 3, nodes: laid.nodes, edges: laid.edges as SparseEdge[] };
}
