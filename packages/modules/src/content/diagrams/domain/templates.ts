import { addEdge, addNode, emptyDiagram, resizeNode, setNodeStyle, type Diagram, type Shape } from "./diagram";
import type { Anchor } from "./anchors";
import { setEdgeRelation } from "./diagram";
import type { UmlRelation } from "./uml";

export const DIAGRAM_TEMPLATES = [
  "flow", "er", "uml", "usecase", "state", "activity",
  // Sistemas y Estudio General (spec 017, RF-13).
  "automataDfa", "memoryStackHeap", "clientServer", "binaryTree",
  "conceptMap", "venn2", "venn3", "cycle", "pyramid", "causeEffect",
] as const;
/** Plantillas cuyas formas se superponen a propósito (diagramas de Venn). */
export const OVERLAPPING_TEMPLATES: readonly DiagramTemplateId[] = ["venn2", "venn3"];
/** Plantillas sin conectores. */
export const EDGELESS_TEMPLATES: readonly DiagramTemplateId[] = ["venn2", "venn3", "pyramid"];
export type DiagramTemplateId = (typeof DIAGRAM_TEMPLATES)[number];

/** Textos de cada plantilla (claves de traducción relativas a `diagram.templates.<id>.`). */
const TEXT_KEYS: Record<DiagramTemplateId, readonly string[]> = {
  flow: ["start", "step", "decision", "yes", "no", "doYes", "doNo", "end"],
  er: ["user", "userFields", "order", "orderFields", "product", "productFields", "places", "contains"],
  uml: ["animal", "animalBody", "dog", "dogBody", "owner", "ownerBody", "has"],
  usecase: ["actor", "admin", "login", "search", "manage", "validate"],
  state: ["pending", "progress", "done", "begin", "finish", "reopen"],
  activity: ["receive", "check", "valid", "invalid", "process", "reject"],
  automataDfa: ["accepts"],
  memoryStackHeap: ["stack", "heap", "mainFrame", "fnFrame", "object", "points", "calls"],
  clientServer: ["client", "internet", "server", "database", "request", "response", "query"],
  binaryTree: ["caption"],
  conceptMap: ["concept", "partA", "partB", "example", "is", "has", "forExample"],
  venn2: ["setA", "setB", "both"],
  venn3: ["setA", "setB", "setC", "all"],
  cycle: ["plan", "do", "check", "act"],
  pyramid: ["top", "middle", "base"],
  causeEffect: ["effect", "method", "people", "materials", "environment"],
};
/** Claves completas que usa la plantilla: la interfaz las traduce al español y al inglés. */
export const templateKeys = (id: DiagramTemplateId): string[] => TEXT_KEYS[id].map((k) => `diagram.templates.${id}.${k}`);

type Builder = { d: Diagram; ids: Record<string, string> };
const put = (b: Builder, key: string, shape: Shape, x: number, y: number, text: string, size?: { w: number; h: number }): void => {
  const added = addNode(b.d, { shape, x, y, text });
  b.d = added.diagram;
  if (size) b.d = resizeNode(b.d, added.node.id, size.w, size.h);
  b.ids[key] = added.node.id;
};
const link = (b: Builder, from: string, to: string, fromAnchor: Anchor, toAnchor: Anchor, label = "", relation?: UmlRelation): void => {
  const r = addEdge(b.d, b.ids[from]!, b.ids[to]!, { fromAnchor, toAnchor, route: "orthogonal" });
  if (!r.ok) throw new Error(`plantilla de diagrama inválida: ${from} → ${to}`);
  b.d = { ...r.value.diagram, edges: r.value.diagram.edges.map((e) => (e.id === r.value.edge.id ? { ...e, label } : e)) };
  if (relation) b.d = setEdgeRelation(b.d, [r.value.edge.id], relation);
};

/** Diagrama de partida con formas y conectores ya unidos; `t` traduce los textos (clave → texto). */
export function diagramTemplate(id: DiagramTemplateId, t: (key: string) => string): Diagram {
  const b: Builder = { d: emptyDiagram(), ids: {} };
  const tx = (k: string) => t(`diagram.templates.${id}.${k}`);
  /** Cuerpo de una clase UML: cada línea traducida lleva la visibilidad pública (+). */
  const members = (k: string) => tx(k).split("\n").map((l) => `+ ${l}`).join("\n");
  if (id === "flow") {
    put(b, "start", "terminator", 200, 0, tx("start"));
    put(b, "step", "process", 200, 90, tx("step"));
    put(b, "decision", "decision", 200, 190, tx("decision"));
    put(b, "yes", "process", 200, 320, tx("doYes"));
    put(b, "no", "process", 420, 200, tx("doNo"));
    put(b, "end", "terminator", 200, 430, tx("end"));
    link(b, "start", "step", "s", "n");
    link(b, "step", "decision", "s", "n");
    link(b, "decision", "yes", "s", "n", tx("yes"));
    link(b, "decision", "no", "e", "w", tx("no"));
    link(b, "yes", "end", "s", "n");
    link(b, "no", "end", "s", "e");
  } else if (id === "er") {
    const box = { w: 180, h: 110 };
    put(b, "user", "process", 0, 0, `${tx("user")}\n${tx("userFields")}`, box);
    put(b, "order", "process", 300, 0, `${tx("order")}\n${tx("orderFields")}`, box);
    put(b, "product", "process", 600, 0, `${tx("product")}\n${tx("productFields")}`, box);
    link(b, "user", "order", "e", "w", `1:N ${tx("places")}`);
    link(b, "order", "product", "e", "w", `N:M ${tx("contains")}`);
  } else if (id === "uml") {
    const box = (key: string) => `${tx(key)}\n${members(`${key}Body`)}`;
    put(b, "animal", "class", 150, 0, box("animal"));
    put(b, "dog", "class", 150, 220, box("dog"));
    put(b, "owner", "class", 480, 220, box("owner"));
    link(b, "dog", "animal", "n", "s", "", "inheritance");
    link(b, "owner", "dog", "w", "e", tx("has"), "aggregation");
  } else if (id === "usecase") {
    put(b, "actor", "actor", 0, 60, tx("actor"));
    put(b, "admin", "actor", 560, 130, tx("admin"));
    put(b, "login", "usecase", 180, 0, tx("login"));
    put(b, "search", "usecase", 180, 130, tx("search"));
    put(b, "manage", "usecase", 340, 220, tx("manage"));
    put(b, "validate", "usecase", 420, 0, tx("validate"));
    link(b, "actor", "login", "e", "w", "", "association");
    link(b, "actor", "search", "e", "w", "", "association");
    link(b, "admin", "manage", "w", "e", "", "association");
    link(b, "login", "validate", "e", "w", "", "include");
  } else if (id === "state") {
    put(b, "start", "initial", 0, 15, "");
    put(b, "pending", "state", 100, 0, tx("pending"));
    put(b, "progress", "state", 360, 0, tx("progress"));
    put(b, "done", "state", 620, 0, tx("done"));
    put(b, "end", "final", 850, 13, "");
    link(b, "start", "pending", "e", "w");
    link(b, "pending", "progress", "e", "w", tx("begin"));
    link(b, "progress", "done", "e", "w", tx("finish"));
    link(b, "done", "progress", "s", "s", tx("reopen"));
    link(b, "done", "end", "e", "w");
  } else if (id === "automataDfa") {
    const st = { w: 70, h: 70 };
    put(b, "start", "initial", 0, 40, "");
    put(b, "q0", "circle", 80, 20, "q0", st);
    put(b, "q1", "circle", 240, 20, "q1", st);
    put(b, "q2", "doubleCircle", 400, 20, "q2", st);
    put(b, "note", "note", 80, 150, tx("accepts"), { w: 390, h: 50 });
    link(b, "start", "q0", "e", "w");
    link(b, "q0", "q1", "e", "w", "a");
    link(b, "q1", "q2", "e", "w", "b");
    link(b, "q2", "q0", "s", "s", "a");
  } else if (id === "memoryStackHeap") {
    put(b, "stack", "freeText", 0, 0, tx("stack"), { w: 170, h: 38 });
    put(b, "main", "memoryCell", 0, 50, tx("mainFrame"));
    put(b, "fn", "memoryCell", 0, 140, tx("fnFrame"));
    put(b, "heap", "freeText", 320, 0, tx("heap"), { w: 170, h: 38 });
    put(b, "object", "memoryCell", 320, 85, tx("object"));
    link(b, "main", "fn", "s", "n", tx("calls"));
    link(b, "fn", "object", "e", "w", tx("points"));
  } else if (id === "clientServer") {
    put(b, "client", "process", 0, 30, tx("client"));
    put(b, "internet", "cloud", 200, 15, tx("internet"));
    put(b, "server", "process", 420, 30, tx("server"));
    put(b, "db", "cylinder", 620, 20, tx("database"));
    link(b, "client", "internet", "e", "w", tx("request"));
    link(b, "internet", "server", "e", "w");
    link(b, "server", "db", "e", "w", tx("query"));
    link(b, "server", "client", "s", "s", tx("response"));
  } else if (id === "binaryTree") {
    const leaf = { w: 60, h: 60 };
    put(b, "n8", "circle", 180, 0, "8", leaf);
    put(b, "n3", "circle", 80, 100, "3", leaf);
    put(b, "n10", "circle", 280, 100, "10", leaf);
    put(b, "n1", "circle", 20, 200, "1", leaf);
    put(b, "n6", "circle", 140, 200, "6", leaf);
    put(b, "caption", "note", 260, 200, tx("caption"), { w: 180, h: 60 });
    link(b, "n8", "n3", "sw", "n");
    link(b, "n8", "n10", "se", "n");
    link(b, "n3", "n1", "sw", "n");
    link(b, "n3", "n6", "se", "n");
  } else if (id === "conceptMap") {
    put(b, "concept", "process", 200, 0, tx("concept"), { w: 160, h: 60 });
    put(b, "partA", "process", 0, 170, tx("partA"));
    put(b, "partB", "process", 210, 170, tx("partB"));
    put(b, "example", "process", 420, 170, tx("example"));
    link(b, "concept", "partA", "s", "n", tx("is"));
    link(b, "concept", "partB", "s", "n", tx("has"));
    link(b, "concept", "example", "s", "n", tx("forExample"));
  } else if (id === "venn2" || id === "venn3") {
    const set = { w: 160, h: 160 };
    put(b, "a", "circle", 0, 0, tx("setA"), set);
    put(b, "b", "circle", 100, 0, tx("setB"), set);
    if (id === "venn3") put(b, "c", "circle", 50, 90, tx("setC"), set);
    put(b, "mid", "freeText", id === "venn2" ? 100 : 85, id === "venn2" ? 61 : 80, tx(id === "venn2" ? "both" : "all"), { w: id === "venn2" ? 60 : 90, h: 38 });
    b.d = setNodeStyle(b.d, [b.ids.a!, b.ids.b!, ...(b.ids.c ? [b.ids.c] : [])], { fillOpacity: 0.45 });
  } else if (id === "cycle") {
    put(b, "plan", "process", 150, 0, tx("plan"));
    put(b, "do", "process", 300, 110, tx("do"));
    put(b, "check", "process", 150, 220, tx("check"));
    put(b, "act", "process", 0, 110, tx("act"));
    link(b, "plan", "do", "e", "n");
    link(b, "do", "check", "s", "e");
    link(b, "check", "act", "w", "s");
    link(b, "act", "plan", "n", "w");
  } else if (id === "pyramid") {
    put(b, "top", "pyramidLevel", 60, 0, tx("top"), { w: 120, h: 54 });
    put(b, "middle", "pyramidLevel", 30, 54, tx("middle"), { w: 180, h: 54 });
    put(b, "base", "pyramidLevel", 0, 108, tx("base"), { w: 240, h: 54 });
  } else if (id === "causeEffect") {
    put(b, "effect", "process", 420, 100, tx("effect"), { w: 160, h: 70 });
    put(b, "method", "process", 0, 0, tx("method"));
    put(b, "people", "process", 200, 0, tx("people"));
    put(b, "materials", "process", 0, 200, tx("materials"));
    put(b, "environment", "process", 200, 200, tx("environment"));
    for (const k of ["method", "people", "materials", "environment"]) link(b, k, "effect", "e", "w");
  } else {
    put(b, "start", "initial", 215, 0, "");
    put(b, "receive", "state", 160, 80, tx("receive"));
    put(b, "check", "decision", 160, 190, tx("check"));
    put(b, "process", "state", 160, 340, tx("process"));
    put(b, "reject", "state", 400, 200, tx("reject"));
    put(b, "end", "final", 213, 450, "");
    link(b, "start", "receive", "s", "n");
    link(b, "receive", "check", "s", "n");
    link(b, "check", "process", "s", "n", `[${tx("valid")}]`);
    link(b, "check", "reject", "e", "w", `[${tx("invalid")}]`);
    link(b, "process", "end", "s", "n");
    link(b, "reject", "end", "s", "e");
  }
  return b.d;
}

