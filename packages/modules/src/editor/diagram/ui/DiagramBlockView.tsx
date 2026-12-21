import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DiagramGallery, type GalleryEntry } from "@vnote/modules/diagrams/ui";
import { diagramToSvg, matrixToSvg, timelineToSvg, treeToSvg } from "@vnote/modules/export";
import { DIAGRAM_TEMPLATES, addChild, diagramTemplate, emptyDiagram, newTree, serializeDiagram, serializeMatrix, template2x2, type DiagramTemplateId, type Tree } from "@vnote/modules/content";
import { DiagramEditor } from "./DiagramEditor";

const CATEGORY: Record<DiagramTemplateId, "general" | "flow" | "systems"> = {
  flow: "flow", activity: "flow", cycle: "flow", causeEffect: "flow", clientServer: "flow",
  er: "systems", uml: "systems", usecase: "systems", state: "systems", automataDfa: "systems", memoryStackHeap: "systems", binaryTree: "systems",
  conceptMap: "general", venn2: "general", venn3: "general", pyramid: "general",
};

/** Bloque `diagram`: vacío y editable muestra la galería (RF-19); con contenido, el lienzo libre. */
/** Otros tipos de bloque que ofrece la galería: al elegirlos, el bloque vacío se convierte (`onConvert`). */
const OTHER_BLOCKS = ["mindmap", "orgchart", "timeline", "matrix", "mermaid"] as const;
function sampleTree(root: string): Tree {
  let t = newTree(root);
  for (const c of ["1", "2", "3"]) { const r = addChild(t, "root", c); if (r.ok) t = r.value.tree; }
  return t;
}
function otherThumb(type: (typeof OTHER_BLOCKS)[number], root: string, mermaid: string): string {
  if (type === "mindmap" || type === "orgchart") return treeToSvg(sampleTree(root), type);
  if (type === "timeline") return timelineToSvg({ events: [{ id: "a", title: "1", date: "2024-01-01" }, { id: "b", title: "2", date: "2024-01-25" }, { id: "c", title: "3", date: "2024-02-20" }] });
  if (type === "matrix") return matrixToSvg(template2x2());
  return mermaid;
}
const OTHER_CATEGORY = { mindmap: "trees", orgchart: "trees", timeline: "trees", matrix: "trees", mermaid: "mermaid" } as const;

export function DiagramBlockView({ value, editable, onChange, onConvert }: { value: string; editable: boolean; onChange: (data: string) => void; onConvert?: (type: string, props?: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  const empty = value.trim() === "";
  const entries = useMemo<GalleryEntry[]>(() => (empty && editable ? [
    ...DIAGRAM_TEMPLATES.map((id) => ({ id, category: CATEGORY[id], title: t(`diagram.templates.${id}.slash`), keywords: [t(`diagram.templates.${id}.hint`)], svg: diagramToSvg(diagramTemplate(id, t)) })),
    ...(onConvert ? OTHER_BLOCKS.map((type) => ({ id: `block:${type}`, category: OTHER_CATEGORY[type], title: t(type === "mermaid" ? "study.mermaid.slash" : `organizer.${type}.slash`), keywords: [t(type === "mermaid" ? "study.mermaid.hint" : `organizer.${type}.hint`)], svg: otherThumb(type, t(`organizer.${type === "mermaid" ? "mindmap" : type}.slash`), diagramToSvg(diagramTemplate("state", t))) })) : []),
  ] : []), [empty, editable, t, onConvert]);
  if (!empty || !editable) return <DiagramEditor value={value} editable={editable} onChange={onChange} />;
  const cats = (["general", "trees", "flow", "systems", ...(onConvert ? ["mermaid"] : [])] as const).map((id) => ({ id, label: t(`diagrams.gallery.categories.${id}`) }));
  return <DiagramGallery entries={entries} categories={cats} onBlank={() => onChange(serializeDiagram(emptyDiagram()))} onPick={(id) => {
    if (!id.startsWith("block:")) return onChange(serializeDiagram(diagramTemplate(id as DiagramTemplateId, t)));
    const type = id.slice(6);
    onConvert?.(type, type === "matrix" ? { data: serializeMatrix(template2x2()) } : undefined);
  }} />;
}
