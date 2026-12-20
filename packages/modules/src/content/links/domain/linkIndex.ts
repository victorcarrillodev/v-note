import type { Block, Inline } from "../../blocks/domain/types";
import { parseDiagram } from "../../diagrams/domain/diagram";
import { parseTree, type TNode } from "../../diagrams/domain/tree";
import { parseTimeline } from "../../diagrams/domain/timeline";
import type { SqlExecutor } from "../../db/ports/sqlStore";

/** Ids de las páginas mencionadas en los bloques o enlazadas desde formas de un lienzo (sin repetir, sin la propia página), recorriendo hijos y tablas. */
export function mentionTargets(pageId: string, blocks: Block[]): string[] {
  const found = new Set<string>();
  const take = (items: Inline[]) => { for (const i of items) if (i.type === "mention" && i.pageId !== "" && i.pageId !== pageId) found.add(i.pageId); };
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.type === "diagram" && typeof b.props.data === "string") {
        const d = parseDiagram(b.props.data);
        if (d.ok) for (const n of d.value.nodes) if (n.page && n.page !== pageId) found.add(n.page);
      }
      if ((b.type === "mindmap" || b.type === "orgchart") && typeof b.props.data === "string") {
        const t = parseTree(b.props.data);
        const visit = (n: TNode) => { if (n.page && n.page !== pageId) found.add(n.page); n.children.forEach(visit); };
        if (t.ok) visit(t.value.root);
      }
      if (b.type === "timeline" && typeof b.props.data === "string") {
        const t = parseTimeline(b.props.data);
        if (t.ok) for (const e of t.value.events) if (e.page && e.page !== pageId) found.add(e.page);
      }
      if (Array.isArray(b.content)) take(b.content);
      else if (b.content?.type === "table") for (const row of b.content.rows) for (const cell of row) take(cell);
      walk(b.children);
    }
  };
  walk(blocks);
  return [...found].sort();
}

/** Reemplaza los enlaces que salen de la página por los del documento (misma transacción que el guardado). */
export async function indexPageLinksIn(tx: SqlExecutor, pageId: string, blocks: Block[]): Promise<void> {
  await tx.exec("DELETE FROM links WHERE from_page_id = ?", [pageId]);
  for (const to of mentionTargets(pageId, blocks)) await tx.exec("INSERT INTO links(from_page_id, to_page_id) VALUES (?, ?)", [pageId, to]);
}
