import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DiagramGallery, type GalleryEntry } from "@vnote/modules/diagrams/ui";
import { diagramToSvg } from "@vnote/modules/export";
import { DIAGRAM_TEMPLATES, diagramTemplate, emptyDiagram, serializeDiagram, type DiagramTemplateId } from "@vnote/modules/content";
import { DiagramEditor } from "./DiagramEditor";

const CATEGORY: Record<DiagramTemplateId, "general" | "flow" | "systems"> = {
  flow: "flow", activity: "flow", cycle: "flow", causeEffect: "flow", clientServer: "flow",
  er: "systems", uml: "systems", usecase: "systems", state: "systems", automataDfa: "systems", memoryStackHeap: "systems", binaryTree: "systems",
  conceptMap: "general", venn2: "general", venn3: "general", pyramid: "general",
};

/** Bloque `diagram`: vacío y editable muestra la galería (RF-19); con contenido, el lienzo libre. */
export function DiagramBlockView({ value, editable, onChange }: { value: string; editable: boolean; onChange: (data: string) => void }) {
  const { t } = useTranslation();
  const empty = value.trim() === "";
  const entries = useMemo<GalleryEntry[]>(() => (empty && editable ? DIAGRAM_TEMPLATES.map((id) => ({
    id, category: CATEGORY[id], title: t(`diagram.templates.${id}.slash`), keywords: [t(`diagram.templates.${id}.hint`)], svg: diagramToSvg(diagramTemplate(id, t)),
  })) : []), [empty, editable, t]);
  if (!empty || !editable) return <DiagramEditor value={value} editable={editable} onChange={onChange} />;
  const cats = (["general", "flow", "systems"] as const).map((id) => ({ id, label: t(`diagrams.gallery.categories.${id}`) }));
  return <DiagramGallery entries={entries} categories={cats} onBlank={() => onChange(serializeDiagram(emptyDiagram()))} onPick={(id) => onChange(serializeDiagram(diagramTemplate(id as DiagramTemplateId, t)))} />;
}
