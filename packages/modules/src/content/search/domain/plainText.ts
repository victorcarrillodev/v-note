import { parseGallery } from "../../blocks/domain/gallery";
import { inlineToText, type Block } from "../../blocks/domain/types";
import { graphicBlockText, isGraphicBlock } from "../../diagrams/domain/blockText";
import { mermaidBlockText } from "@vnote/modules/diagrams";

const inlineText = inlineToText;

/** Texto buscable de una gráfica: título, subtítulo y los encabezados y celdas de texto de sus datos. */
function chartText(data: unknown): string[] {
  if (typeof data !== "string" || data === "") return [];
  try {
    const j = JSON.parse(data) as { style?: { title?: unknown; subtitle?: unknown }; table?: { columns?: unknown; rows?: unknown } };
    const out: unknown[] = [j.style?.title, j.style?.subtitle, ...(Array.isArray(j.table?.columns) ? j.table.columns : []), ...(Array.isArray(j.table?.rows) ? j.table.rows.flat() : [])];
    return out.filter((v): v is string => typeof v === "string" && v.trim() !== "");
  } catch { return []; }
}

function blockText(b: Block): string[] {
  const lines: string[] = [];
  if (Array.isArray(b.content)) {
    const t = inlineText(b.content);
    if (t !== "") lines.push(t);
  } else if (b.content?.type === "table") {
    for (const row of b.content.rows) {
      const r = row.map(inlineText).filter((c) => c !== "").join(" ");
      if (r !== "") lines.push(r);
    }
  }
  if (b.type === "image" || b.type === "file") {
    const parts = [b.props.name, b.props.caption].filter((v): v is string => typeof v === "string" && v !== "");
    if (parts.length) lines.push(parts.join(" "));
  }
  if (b.type === "gallery") for (const g of parseGallery(b.props.images)) { const t = [g.name, g.caption].filter((v) => v !== "").join(" "); if (t !== "") lines.push(t); }
  // Bloques de estudio: su texto vive en las propiedades.
  const studyText = b.type === "equation" ? [b.props.formula] : b.type === "mermaid" ? [typeof b.props.code === "string" ? mermaidBlockText(b.props.code) : ""] : b.type === "flashcard" ? [b.props.front, b.props.back] : [];
  for (const v of studyText) if (typeof v === "string" && v !== "") lines.push(v);
  if (b.type === "chart") lines.push(...chartText(b.props.data));
  if (isGraphicBlock(b)) { const t = graphicBlockText(b); if (t !== "") lines.push(t); }
  for (const child of b.children) lines.push(...blockText(child));
  return lines;
}

/** Texto plano de una página para el índice de búsqueda: un bloque por línea, sin estilos. */
export const blocksToPlainText = (blocks: Block[]): string => blocks.flatMap(blockText).join("\n");
