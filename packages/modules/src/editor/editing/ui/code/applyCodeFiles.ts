import type { Transaction } from "prosemirror-state";
import { yUndoPluginKey } from "y-prosemirror";
import { currentCodeFile, fileNameError, groupCodeFiles, planCodeFile, type Block, type CodeFileChange } from "@vnote/modules/content";
import type { LooseEditor } from "../looseEditor";

/** Extensión de los lenguajes cuyo identificador no lo es. */
const EXTENSIONS: Record<string, string> = { text: "txt", javascript: "js", typescript: "ts", python: "py", bash: "sh", markdown: "md", yaml: "yml", rust: "rs" };

/** `main.py`, `main2.py`…: el primero que no esté en uso. */
function freeName(language: string, taken: readonly string[]): string {
  for (let n = 1; ; n++) {
    const name = `main${n > 1 ? n : ""}.${EXTENSIONS[language] ?? language}`;
    if (!fileNameError(name, taken)) return name;
  }
}

function positionOf({ doc }: Transaction, id: string): number {
  let at = -1;
  doc.descendants((node, pos) => {
    if (at < 0 && node.attrs.id === id) at = pos;
    return at < 0;
  });
  return at;
}

/** Quita el bloque; si tiene hijos, suben a su lugar. */
function removeBlock(editor: LooseEditor, tr: Transaction, id: string): void {
  const pos = positionOf(tr, id);
  const node = tr.doc.nodeAt(pos)!;
  if (node.childCount > 1) tr.replaceWith(pos, pos + node.nodeSize, node.lastChild!.content);
  else editor.removeBlocks([id]);
}

/** Pone en cada lugar otro bloque, con su id, sus props y su texto; los hijos del lugar no se tocan. */
function permute(tr: Transaction, moves: readonly { slot: string; id: string }[]): void {
  const placed = moves.map(({ slot, id }) => ({ pos: positionOf(tr, slot), id, content: tr.doc.nodeAt(positionOf(tr, id))!.firstChild! }));
  // De abajo arriba: cambiar un lugar no mueve los que faltan.
  for (const { pos, id, content } of placed.sort((a, b) => b.pos - a.pos)) {
    tr.replaceWith(pos + 1, pos + 1 + tr.doc.nodeAt(pos)!.firstChild!.nodeSize, content);
    tr.setNodeAttribute(pos, "id", id);
  }
}

function insertAtEnd(editor: LooseEditor, blocks: object[]): void {
  const last = editor.document.at(-1) as Block;
  const blank = last.type === "paragraph" && Array.isArray(last.content) && last.content.length === 0 && last.children.length === 0;
  editor.insertBlocks(blocks, last.id, blank ? "before" : "after"); // la línea vacía del final sigue al final
}

/**
 * Aplica todos los archivos en una sola transacción deshacible; no hace nada si no hay cambios.
 * Un bloque independiente que se dividió recibe un nombre (`main.py`): sin él, sus partes serían bloques sueltos y no un archivo.
 */
export function applyCodeFiles(editor: LooseEditor, changes: readonly CodeFileChange[]): void {
  const page = editor.document as Block[];
  const taken = [...groupCodeFiles(page).keys(), ...changes.map((c) => c.name ?? c.opened.name)];
  const all = changes.map((c) => c.opened);
  const plans = changes.map(({ opened, fragments, name, language }) => {
    let finalName = name;
    if (!(name ?? opened.name) && fragments.length > 1 && !currentCodeFile(page, opened, all).name) {
      finalName = freeName(language ?? opened.language, taken);
      taken.push(finalName);
    }
    return planCodeFile(page, opened, fragments, { name: finalName, language }, all);
  }).filter((p) => p.updates.length + p.inserts.length + p.removes.length + p.moves.length > 0);
  if (plans.length === 0) return;

  // Yjs junta en un paso lo que ocurre en medio segundo: sin este corte, Deshacer se llevaría también lo escrito justo antes o después.
  const cutHistory = () => yUndoPluginKey.getState(editor.prosemirrorState)?.undoManager.stopCapturing();
  cutHistory();
  editor.transact((tr: Transaction) => {
    // Por fases y no por archivo: un ancla puede ser un bloque que otro archivo elimina.
    for (const { id, text, ...props } of plans.flatMap((p) => p.updates)) editor.updateBlock(id, { props, ...(text !== undefined && { content: text || [] }) }); // `""` se ignoraría
    for (const { anchor, placement, props, texts } of plans.flatMap((p) => p.inserts)) {
      const blocks = texts.map((content) => ({ type: "codeBlock", props, content }));
      if (anchor === null) insertAtEnd(editor, blocks);
      else editor.insertBlocks(blocks, anchor, placement);
    }
    for (const id of plans.flatMap((p) => p.removes)) removeBlock(editor, tr, id);
    permute(tr, plans.flatMap((p) => p.moves));
  });
  cutHistory();
}
