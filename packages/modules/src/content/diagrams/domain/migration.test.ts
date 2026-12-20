// Spec 017, T-043: migración y respaldo de diagramas con DIAGRAM_VERSION = 3.
import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { DIAGRAM_VERSION, addNode, emptyDiagram, parseDiagram, serializeDiagram, setDiagramMeta } from "./diagram";
import { serializeTree, newTree, setTreeMeta, setLayoutMode } from "./tree";
import { serializeTimeline, addFreeEvent, setTimelineMeta } from "./timeline";
import { serializeMatrix, matrixFromTemplate, setMatrixMeta } from "./matrix";
import { toYjs } from "../../blocks/domain/toYjs";
import { fromYjs } from "../../blocks/domain/fromYjs";
import type { Block } from "../../blocks/domain/types";

const must = <T,>(r: { ok: boolean; value?: T }): T => { if (!r.ok) throw new Error("parse"); return r.value as T; };
const v2 = JSON.stringify({ version: 2, nodes: [{ id: "a", shape: "process", x: 0, y: 0, w: 120, h: 60, text: "A" }], edges: [] });

describe("diagramas v2 → v3", () => {
  it("un diagrama v2 se abre y se vuelve a guardar como v2 si no usa nada nuevo", () => {
    const r = parseDiagram(v2);
    expect(r.ok && r.value.nodes[0]!.text).toBe("A");
    expect(JSON.parse(serializeDiagram(must(r))).version).toBe(2);
  });
  it("al usar título (función v3) se guarda como v3 y una versión futura se rechaza", () => {
    const r = parseDiagram(v2);
    const d = setDiagramMeta(must(r), { title: "T" });
    expect(JSON.parse(serializeDiagram(d)).version).toBe(DIAGRAM_VERSION);
    expect(parseDiagram(JSON.stringify({ version: DIAGRAM_VERSION + 1, nodes: [], edges: [] })).ok).toBe(false);
  });
});

describe("respaldo: los bloques de diagrama sobreviven a Yjs sin pérdida", () => {
  it("diagrama, árbol, línea de tiempo y matriz con meta, estilo y enlaces", () => {
    const d = setDiagramMeta(addNode(emptyDiagram(), { shape: "cylinder", x: 0, y: 0, text: "BD" }).diagram, { title: "Sistema", look: "sketch", scheme: "pastel" });
    const tree = setLayoutMode(setTreeMeta(newTree("Raíz"), { caption: "Fig." }), "synoptic");
    const tl = setTimelineMeta(addFreeEvent({ events: [] }, { when: "Fase 1", title: "Inicio", id: "e" }).timeline, { title: "Plan" });
    const mx = setMatrixMeta(matrixFromTemplate("swot"), { title: "FODA" });
    const blocks: Block[] = [
      { id: "1", type: "diagram", props: { data: serializeDiagram(d) }, content: undefined, children: [] },
      { id: "2", type: "mindmap", props: { data: serializeTree(tree) }, content: undefined, children: [] },
      { id: "3", type: "timeline", props: { data: serializeTimeline(tl) }, content: undefined, children: [] },
      { id: "4", type: "matrix", props: { data: serializeMatrix(mx) }, content: undefined, children: [] },
    ];
    const doc = new Y.Doc();
    toYjs(blocks, doc.getXmlFragment("doc"));
    const back = fromYjs(doc.getXmlFragment("doc"));
    expect(back.map((b) => b.props.data)).toEqual(blocks.map((b) => b.props.data));
  });
});
