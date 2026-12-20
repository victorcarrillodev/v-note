import { useTranslation } from "react-i18next";
import { useBlockNoteEditor, useComponentsContext, useEditorSelectionChange } from "@blocknote/react";
import { useState } from "react";
import { Menu } from "@vnote/shared/design";
import { outlineToFlowDiagram, outlineToTree } from "@vnote/modules/diagrams";
import { parseDiagram, serializeDiagram, serializeTree, type Tree } from "@vnote/modules/content";

const LIST_TYPES = new Set(["bulletListItem", "numberedListItem", "checkListItem"]);
type B = { id: string; type: string; content?: unknown; children?: B[] };
const textOf = (b: B) => (Array.isArray(b.content) ? (b.content as { text?: string }[]).map((c) => c.text ?? "").join("") : "");
const lines = (bs: B[], depth = 0): string[] => bs.flatMap((b) => [`${"  ".repeat(depth)}- ${textOf(b)}`, ...lines(b.children ?? [], depth + 1)]);

/** Convierte las listas seleccionadas en un diagrama (spec 017, RF-21); el texto de la lista se conserva en el diagrama. */
export function ListToDiagramButton() {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor();
  const Components = useComponentsContext();
  const [, bump] = useState(0);
  useEditorSelectionChange(() => bump((n) => n + 1), editor);
  if (!Components || !editor.isEditable) return null;
  const picked = (editor.getSelection()?.blocks ?? [editor.getTextCursorPosition().block]) as unknown as B[];
  // Con padres e hijos seleccionados a la vez, solo se parte de los de más arriba: los hijos ya van dentro.
  const ids = new Set(picked.map((b) => b.id));
  const tops = picked.filter((b) => !ids.has((editor.getParentBlock(b.id as never) as { id?: string } | undefined)?.id ?? ""));
  if (tops.length === 0 || !tops.every((b) => LIST_TYPES.has(b.type))) return null;
  const text = lines(tops).join("\n");

  const replace = (type: string, data: string) => { editor.replaceBlocks(tops.map((b) => b.id) as never, [{ type, props: { data } } as never]); };
  const asTree = (type: "mindmap" | "orgchart", layoutMode?: Tree["layoutMode"]) => () => {
    const o = outlineToTree(text, t("editor.listToDiagram.root"));
    if (o) replace(type, serializeTree({ root: o.root, ...(layoutMode ? { layoutMode } : {}) }));
  };
  const asFlow = () => {
    const d = outlineToFlowDiagram(text);
    const r = d ? parseDiagram(JSON.stringify(d)) : null;
    if (r?.ok) replace("diagram", serializeDiagram(r.value));
  };
  return (
    <span className="inline-flex items-center">
      <Menu label={t("editor.listToDiagram.button")} icon="graph" items={[
        { label: t("editor.listToDiagram.mindmap"), onSelect: asTree("mindmap") },
        { label: t("editor.listToDiagram.orgchart"), onSelect: asTree("orgchart") },
        { label: t("editor.listToDiagram.flow"), onSelect: asFlow },
      ]} />
    </span>
  );
}
