import { addEdge, addNode, emptyDiagram, resizeNode, type Diagram, type Shape } from "./diagram";
import type { Anchor } from "./anchors";
import { setEdgeRelation } from "./diagram";
import type { UmlRelation } from "./uml";

export const DIAGRAM_TEMPLATES = ["flow", "er", "uml", "usecase", "state", "activity"] as const;
export type DiagramTemplateId = (typeof DIAGRAM_TEMPLATES)[number];

/** Textos de cada plantilla (claves de traducción relativas a `diagram.templates.<id>.`). */
const TEXT_KEYS: Record<DiagramTemplateId, readonly string[]> = {
  flow: ["start", "step", "decision", "yes", "no", "doYes", "doNo", "end"],
  er: ["user", "userFields", "order", "orderFields", "product", "productFields", "places", "contains"],
  uml: ["animal", "animalBody", "dog", "dogBody", "owner", "ownerBody", "has"],
  usecase: ["actor", "admin", "login", "search", "manage", "validate"],
  state: ["pending", "progress", "done", "begin", "finish", "reopen"],
  activity: ["receive", "check", "valid", "invalid", "process", "reject"],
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

