// Cambios en una fila de columnas (spec 018 §5): cada uno es una transacción y un paso de Deshacer, y conserva bloques, ids y cursor.
import { createExtension } from "@blocknote/core";
import { Fragment, type Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { ySyncPluginKey, yUndoPluginKey } from "y-prosemirror";
import { columnWidths, moveColumn as reorder, removeColumn as withoutColumn } from "@vnote/modules/content";
import type { LooseEditor } from "./looseEditor";

function positionOf(doc: Node, id: string): number {
  let at = -1;
  doc.descendants((n, pos) => { if (at < 0 && n.attrs.id === id) at = pos; return at < 0 && !n.isTextblock; });
  return at;
}

function change(editor: LooseEditor, rowId: string, edit: (tr: Transaction, pos: number, row: Node) => void): void {
  // Yjs junta en un paso lo que ocurre en medio segundo: sin este corte, Deshacer se llevaría también lo escrito justo antes o después.
  const cutHistory = () => yUndoPluginKey.getState(editor.prosemirrorState)?.undoManager.stopCapturing();
  cutHistory();
  editor.transact((tr: Transaction) => {
    const pos = positionOf(tr.doc, rowId);
    if (pos >= 0) edit(tr, pos, tr.doc.nodeAt(pos)!);
  });
  cutHistory();
}

const eachColumn = (row: Node, pos: number, run: (at: number, i: number) => void) => row.forEach((_, offset, i) => run(pos + 1 + offset, i));

export function saveWidths(editor: LooseEditor, rowId: string, widths: readonly number[]): void {
  change(editor, rowId, (tr, pos, row) => {
    if (row.childCount === widths.length) eachColumn(row, pos, (at, i) => tr.setNodeAttribute(at, "width", widths[i]));
  });
}

/** Cambia las columnas de la fila; el cursor sigue en su bloque aunque cambie de sitio. */
function rearrange(editor: LooseEditor, rowId: string, next: (columns: Node[]) => Node[]): void {
  change(editor, rowId, (tr, pos, row) => {
    const { $anchor } = tr.selection, end = pos + row.nodeSize;
    let depth = $anchor.depth;
    while (depth > 1 && !$anchor.node(depth).attrs.id) depth--;
    const id = $anchor.node(depth).attrs.id as string, offset = $anchor.pos - $anchor.before(depth);
    tr.replaceWith(pos + 1, end - 1, next([...row.content.content]));
    if ($anchor.pos <= pos || $anchor.pos >= end) return;
    const at = positionOf(tr.doc, id); // -1: era un párrafo en blanco que no se conservó
    tr.setSelection(TextSelection.near(tr.doc.resolve(at < 0 ? pos + 1 : at + offset)));
  });
}

export const moveColumn = (editor: LooseEditor, rowId: string, from: number, to: number): void =>
  rearrange(editor, rowId, (columns) => reorder(columns, from, to));

const isBlank = (b: Node): boolean => b.childCount === 1 && b.firstChild!.type.name === "paragraph" && b.firstChild!.content.size === 0;
export const removeColumn = (editor: LooseEditor, rowId: string, i: number): void =>
  rearrange(editor, rowId, (columns) => {
    const contents = withoutColumn(columns.map((c) => c.content.content), i, isBlank);
    return columns.filter((_, k) => k !== i).map((c, k) => c.copy(Fragment.from(contents[k]!)));
  });

/** Agrega una columna vacía al final y pone ahí el cursor. */
export function addColumn(editor: LooseEditor, rowId: string): void {
  change(editor, rowId, (_tr, _pos, row) => {
    const [made] = editor.insertBlocks([{ type: "column", children: [{ type: "paragraph" }] }], row.lastChild!.attrs.id, "after");
    editor.setTextCursorPosition(made.children[0].id, "start");
  });
}

/**
 * RF-66: si una acción de la persona deja anchos que ya no cuadran (se agregó o se fue una columna, por la vía que sea), se borran y la
 * fila queda a partes iguales, dentro del mismo paso de Deshacer. Lo que llega de Yjs no se toca: abrir o sincronizar no debe escribir.
 */
export const columnWidthsExtension = () => createExtension({
  key: "vnColumnWidths",
  prosemirrorPlugins: [new Plugin({
    key: new PluginKey("vnColumnWidths"),
    appendTransaction(trs, _old, { doc, tr }) {
      if (!trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta(ySyncPluginKey))) return null;
      doc.descendants((row, pos) => {
        if (row.type.name !== "columnList") return !row.isTextblock;
        const stored = row.content.content.map((c) => c.attrs.width as number | undefined);
        if (stored.some((w) => w != null) && columnWidths(stored).some((w, i) => w !== stored[i])) eachColumn(row, pos, (at) => tr.setNodeAttribute(at, "width", undefined));
        return false;
      });
      return tr.docChanged ? tr : null;
    },
  })],
});
