/** Comandos de la vista de archivo completo. Todos son `Command` de ProseMirror: `(state, dispatch?) => boolean`. */
import { TextSelection, type Command, type EditorState, type Transaction } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import type { Node as PMNode } from "prosemirror-model";
import { splitRange, type CodeFile } from "@vnote/modules/content";
import { baseOf, fileDoc, fileSchema, firstLineOf, lineIndexAt, linesOf, newKey, placeAt, placeOf, type FileFragment, type Place } from "./fileModel";
import { currentMatch, fileKey, findMatches, foldTransaction, type FileMatch, type FileMeta, type FileNotice } from "./fileState";
import { commentEdits, indentEdits, indentUnit, outdentEdits, type Indent, type LineEdit } from "./lineEdits";

interface TextEdit { readonly from: number; readonly to: number; readonly text: string }

const meta = (tr: Transaction, value: FileMeta): Transaction => tr.setMeta(fileKey, value);
/** Acción sobre los fragmentos: siempre es su propio paso al deshacer. */
const structural = (tr: Transaction, notice: FileNotice): Transaction => closeHistory(meta(tr, { structure: true, notice })).scrollIntoView();
const put = (tr: Transaction, from: number, to: number, text: string): Transaction => (text ? tr.replaceWith(from, to, fileSchema.text(text)) : tr.delete(from, to));

/** Fragmentos que toca un tramo, con la parte de cada uno. */
function parts(doc: PMNode, from: number, to: number): (Place & { from: number; to: number })[] {
  const out: (Place & { from: number; to: number })[] = [];
  doc.forEach((node, offset, index) => {
    const start = offset + 1;
    const end = start + node.content.size;
    if (from <= end && to >= start) out.push({ index, node, start, from: Math.max(from, start), to: Math.min(to, end) });
  });
  return out;
}

/** Sustituye un tramo por texto. Si cruza fragmentos, vacía la parte de cada uno y conserva sus bloques (RF-58). */
export function replaceText(state: EditorState, from: number, to: number, text: string): Transaction {
  const touched = parts(state.doc, from, to);
  const at = touched[0]?.from ?? placeAt(state.doc, from).start;
  const tr = state.tr;
  for (const p of touched.toReversed()) tr.delete(p.from, p.to);
  put(tr, at, at, text);
  return tr.setSelection(TextSelection.create(tr.doc, at + text.length)).scrollIntoView();
}

/** Suelta texto arrastrado en `pos`; si se movió desde el propio editor, lo quita de donde estaba. */
export function dropText(state: EditorState, pos: number, text: string, moved: boolean): Transaction {
  const { from, to } = state.selection;
  pos = parts(state.doc, pos, pos)[0]?.from ?? placeAt(state.doc, pos).start;
  if (!moved) return replaceText(state, pos, pos, text);
  if (pos >= from && pos <= to) return state.tr;
  const tr = state.tr;
  for (const p of parts(state.doc, from, to).toReversed()) tr.delete(p.from, p.to);
  const at = tr.mapping.map(pos);
  return put(tr, at, at, text).setSelection(TextSelection.create(tr.doc, at, at + text.length)).scrollIntoView();
}

/** Aplica ediciones ordenadas y sin solapar con un solo reemplazo por fragmento: miles de cambios siguen siendo un paso barato. */
function applyEdits(state: EditorState, edits: readonly TextEdit[]): Transaction {
  const tr = state.tr;
  const { doc, selection } = state;
  for (const p of parts(doc, 0, doc.content.size).toReversed()) {
    const mine = edits.filter((e) => e.from >= p.start && e.to <= p.start + p.node.content.size);
    if (!mine.length) continue;
    const [from, to] = [mine[0]!.from, mine.at(-1)!.to];
    const source = p.node.textContent;
    let text = "";
    let at = from;
    for (const e of mine) { text += source.slice(at - p.start, e.from - p.start) + e.text; at = e.to; }
    put(tr, from, to, text);
  }
  const map = (pos: number): number => {
    let shift = 0;
    for (const e of edits) {
      if (e.from > pos) break;
      if (e.to > pos) return e.from + shift + Math.min(pos - e.from, e.text.length);
      shift += e.text.length - (e.to - e.from);
    }
    return pos + shift;
  };
  return tr.setSelection(TextSelection.create(tr.doc, map(selection.anchor), map(selection.head)));
}

/** Líneas que toca la selección en cada fragmento. Una selección que termina al inicio de una línea no la incluye, tampoco si es la primera de un fragmento. */
function selectedLines(state: EditorState): { place: Place; first: number; last: number }[] {
  const { from, to } = state.selection;
  return parts(state.doc, from, to).filter((p) => from >= p.start || to > p.start).map((p) => {
    const lines = linesOf(p.node);
    const first = lineIndexAt(lines, p.from - p.start);
    const last = lineIndexAt(lines, p.to - p.start);
    return { place: p, first, last: last > first && p.start + lines[last]!.from === p.to ? last - 1 : last };
  });
}

/** Ediciones por línea sobre lo seleccionado, en una sola transacción. `edit` recibe las líneas de un fragmento y las de toda la selección. */
const editLines = (edit: (lines: readonly string[], language: string, selection: readonly string[]) => readonly LineEdit[] | null): Command => (state, dispatch) => {
  const edits: TextEdit[] = [];
  const picked = selectedLines(state).map(({ place: { node, start }, first, last }) => {
    const lines = linesOf(node).slice(first, last + 1);
    return { start, lines, language: String(node.attrs.language), texts: lines.map((l) => node.textContent.slice(l.from, l.to)) };
  });
  const selection = picked.flatMap((p) => p.texts);
  for (const { start, lines, language, texts } of picked) {
    const result = edit(texts, language, selection);
    if (!result) return false;
    for (const e of result) { const from = start + lines[e.line]!.from + e.at; edits.push({ from, to: from + e.remove, text: e.text }); }
  }
  if (edits.length) dispatch?.(applyEdits(state, edits).scrollIntoView());
  return true;
};

/** Comenta o descomenta. `false` si el lenguaje no tiene comentarios. */
export const toggleComment: Command = editLines(commentEdits);
export const outdent = (indent: Indent): Command => editLines((lines) => outdentEdits(lines, indent));
/** Con selección sangra sus líneas; sin ella, inserta hasta la siguiente parada. */
export const indentMore = (indent: Indent): Command => (state, dispatch) => {
  const { empty, head } = state.selection;
  if (!empty) return editLines((lines) => indentEdits(lines, indent))(state, dispatch);
  const { node, start } = placeAt(state.doc, head);
  const column = head - start - linesOf(node)[lineIndexAt(linesOf(node), head - start)]!.from;
  dispatch?.(replaceText(state, head, head, indent.kind === "tab" ? indentUnit(indent) : " ".repeat(indent.size - (column % indent.size))));
  return true;
};

/** Mueve las líneas seleccionadas una posición, sin salir del fragmento. */
export const moveLines = (direction: -1 | 1): Command => (state, dispatch) => {
  const [range, other] = selectedLines(state);
  if (!range || other) return false;
  const { place: { node, start }, first, last } = range;
  const lines = linesOf(node);
  const neighbour = lines[direction < 0 ? first - 1 : last + 1];
  if (!neighbour) return false;
  const text = node.textContent;
  const block = text.slice(lines[first]!.from, lines[last]!.to);
  const swapped = text.slice(neighbour.from, neighbour.to);
  const [from, to] = direction < 0 ? [neighbour.from, lines[last]!.to] : [lines[first]!.from, neighbour.to];
  const shift = (swapped.length + 1) * direction;
  const { anchor, head } = state.selection;
  const end = start + node.content.size;
  const map = (pos: number) => Math.min(Math.min(pos, end) + shift, end); // la selección puede acabar en el fragmento siguiente
  const tr = put(state.tr, start + from, start + to, direction < 0 ? `${block}\n${swapped}` : `${swapped}\n${block}`);
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, map(anchor), map(head))).scrollIntoView());
  return true;
};

/** Divide el fragmento en el cursor (mismas reglas que `splitFragment` del dominio). */
export const splitFragmentAtCursor: Command = (state, dispatch) => {
  const { head } = state.selection;
  const { node, start } = placeAt(state.doc, head);
  const { from, to } = splitRange(node.textContent, head - start);
  const fresh = { ...node.attrs, id: null, key: newKey(), hidden: false };
  const newFirst = from === 0 && to < node.content.size;
  const tr = state.tr.delete(start + from, start + to);
  tr.split(start + from, 1, [{ type: node.type, attrs: newFirst ? node.attrs : fresh }]);
  if (newFirst) tr.setNodeMarkup(start - 1, null, fresh);
  tr.setSelection(TextSelection.create(tr.doc, start + from + 2));
  dispatch?.(structural(tr, { type: "split", total: tr.doc.childCount }));
  return true;
};

/** Une el fragmento `index` (por defecto, el del cursor) con el siguiente; conserva el bloque que ya existe en la página. */
export const joinNext = (index?: number): Command => (state, dispatch) => {
  const { doc, selection } = state;
  const i = index ?? placeAt(doc, selection.head).index;
  if (i < 0 || i >= doc.childCount - 1) return false;
  const { node, start } = placeOf(doc, i);
  const end = start + node.content.size;
  const tr = put(state.tr, end, end, "\n").join(end + 2);
  if (node.attrs.id === null) tr.setNodeMarkup(start - 1, null, doc.child(i + 1).attrs);
  // El cursor al final del primero se queda ahí, no tras el salto insertado.
  const map = (pos: number) => (pos <= end ? pos : pos - 1);
  tr.setSelection(TextSelection.create(tr.doc, map(selection.anchor), map(selection.head)));
  dispatch?.(structural(tr, { type: "join", total: tr.doc.childCount }));
  return true;
};
export const joinPrevious = (index?: number): Command => (state, dispatch) => joinNext((index ?? placeAt(state.doc, state.selection.head).index) - 1)(state, dispatch);

/** Lleva el fragmento `from` a la posición final `to`. */
export const moveFragmentTo = (from: number, to: number): Command => (state, dispatch) => {
  const { doc, selection } = state;
  if (from === to || Math.min(from, to) < 0 || Math.max(from, to) >= doc.childCount) return false;
  const moved = placeOf(doc, from);
  const caret = placeAt(doc, selection.head);
  const tr = state.tr.delete(moved.start - 1, moved.start - 1 + moved.node.nodeSize);
  // `to` es un índice de la lista final: ya sin el fragmento, va delante del que ocupa ese lugar.
  tr.insert(to < tr.doc.childCount ? placeOf(tr.doc, to).start - 1 : tr.doc.content.size, moved.node);
  const now = tr.doc.children.findIndex((n) => n.attrs.key === caret.node.attrs.key);
  tr.setSelection(TextSelection.create(tr.doc, placeOf(tr.doc, now).start + selection.head - caret.start));
  dispatch?.(structural(tr, { type: "move", from, to, total: doc.childCount }));
  return true;
};
/** Sube (-1) o baja (1) el fragmento `index`, por defecto el del cursor. */
export const moveFragmentBy = (delta: -1 | 1, index?: number): Command => (state, dispatch) => {
  const from = index ?? placeAt(state.doc, state.selection.head).index;
  return moveFragmentTo(from, from + delta)(state, dispatch);
};
/** Muestra el arrastre de un fragmento y dónde caería; `null` lo quita. No cambia el texto. */
export const showDrag = (drag: FileMeta["drag"]): Command => (state, dispatch) => { dispatch?.(meta(state.tr, { drag })); return true; };

export const setFileLanguage = (language: string): Command => (state, dispatch) => {
  const tr = state.tr;
  state.doc.forEach((node, pos) => { if (node.attrs.language !== language) tr.setNodeMarkup(pos, null, { ...node.attrs, language }); });
  if (!tr.docChanged) return false;
  dispatch?.(tr);
  return true;
};

/** «Recargar»: trae la versión de la página como un paso que se puede deshacer; desde ahí se cuentan los cambios, y al deshacer, desde la anterior. */
export const reloadFile = (fragments: readonly FileFragment[], language: string, opened?: CodeFile): Command => (state, dispatch) => {
  const { doc, selection } = state;
  const next = fileDoc(fragments, language, opened);
  const tr = state.tr;
  if (!next.sameMarkup(doc)) tr.setDocAttribute("base", baseOf(next));
  if (!next.content.eq(doc.content)) {
    const { index, start } = placeAt(doc, selection.head);
    tr.replaceWith(0, doc.content.size, next.content);
    const place = placeOf(tr.doc, Math.min(index, next.childCount - 1));
    tr.setSelection(TextSelection.create(tr.doc, place.start + Math.min(selection.head - start, place.node.content.size)));
  }
  dispatch?.(closeHistory(meta(tr, { structure: true })));
  return true;
};

/** Lleva el cursor al inicio de una línea (desde 1) del archivo; fuera de rango va al extremo. */
export const goToLine = (line: number): Command => (state, dispatch) => {
  const { doc } = state;
  let index = 0;
  while (index < doc.childCount - 1 && firstLineOf(doc, index + 1) < line) index++;
  const { node, start } = placeOf(doc, index);
  const lines = linesOf(node);
  const at = Math.max(0, Math.min((Math.trunc(line) || 1) - 1 - firstLineOf(doc, index), lines.length - 1));
  dispatch?.(state.tr.setSelection(TextSelection.create(doc, start + lines[at]!.from)).scrollIntoView());
  return true;
};

/** Líneas de un fragmento que no están dentro de un pliegue. */
function shownLines(state: EditorState, { node, start }: Place): number[] {
  const { folds } = fileKey.getState(state)!;
  const lines = linesOf(node);
  const shown: number[] = [];
  for (let i = 0; i < lines.length; i = (folds.includes(start + lines[i]!.from) ? lines[i]!.foldEnd : i) + 1) shown.push(i);
  return shown;
}

/**
 * Flechas que cambian de línea. El navegador no cruza los separadores (no son editables), se atasca en el número al ir a la izquierda y olvida la columna
 * al pasar por una línea corta. `column` es la que se quiere conservar. `false`: lo resuelve el navegador (dentro de una línea o entre filas de una línea ajustada).
 */
export const moveCaret = (delta: -1 | 1, vertical: boolean, extend: boolean, { column, wrapped = false }: { column?: number; wrapped?: boolean } = {}): Command => (state, dispatch, view) => {
  const { doc, selection: { empty, anchor, head } } = state;
  if (!empty && !extend) return false;
  const place = placeAt(doc, head);
  const offset = head - place.start;
  const lines = linesOf(place.node);
  const index = lineIndexAt(lines, offset);
  const line = lines[index]!;
  if (!vertical && offset !== (delta < 0 ? line.from : line.to)) return false;
  const shown = shownLines(state, place);
  const inside = shown[shown.indexOf(index) + delta];
  if (vertical && wrapped && (inside !== undefined || (empty && !view?.endOfTextblock(delta < 0 ? "up" : "down")))) return false;
  if (inside === undefined && !doc.maybeChild(place.index + delta)) return false;
  const to = inside === undefined ? placeOf(doc, place.index + delta) : place;
  const target = linesOf(to.node)[inside ?? (delta < 0 ? shownLines(state, to).at(-1)! : 0)]!;
  const pos = to.start + (vertical ? Math.min(target.from + (column ?? offset - line.from), target.to) : delta < 0 ? target.to : target.from);
  dispatch?.(state.tr.setSelection(TextSelection.create(doc, extend ? anchor : pos, pos)).scrollIntoView());
  return true;
};

/** Pliega o abre la línea del cursor o, si no se puede, la región más cercana que la contiene. */
export const toggleFold: Command = (state, dispatch) => {
  const { node, start } = placeAt(state.doc, state.selection.head);
  const lines = linesOf(node);
  const at = lineIndexAt(lines, state.selection.head - start);
  for (let i = at; i >= 0; i--) {
    if (lines[i]!.foldEnd > i && lines[i]!.foldEnd >= at) { dispatch?.(foldTransaction(state, start + lines[i]!.from)); return true; }
  }
  return false;
};

const select = (tr: Transaction, m: FileMatch): Transaction => tr.setSelection(TextSelection.create(tr.doc, m.from, m.to)).scrollIntoView();

/** Busca y selecciona la primera coincidencia desde el cursor. Con `query` vacío quita el resalte. */
export const searchFile = (query: string, matchCase = false): Command => (state, dispatch) => {
  const matches = findMatches(state.doc, query, matchCase);
  const match = matches.find((m) => m.from >= state.selection.from) ?? matches[0];
  const tr = meta(state.tr, { search: { query, matchCase } });
  dispatch?.(match ? select(tr, match) : tr);
  return matches.length > 0;
};

/** Selecciona la coincidencia siguiente (1) o anterior (-1), dando la vuelta. */
export const findMatch = (direction: -1 | 1): Command => (state, dispatch) => {
  const { matches } = fileKey.getState(state)!;
  const { from, to } = state.selection;
  const match = direction > 0 ? matches.find((m) => m.from >= to) ?? matches[0] : matches.findLast((m) => m.to <= from) ?? matches.at(-1);
  if (!match) return false;
  dispatch?.(select(state.tr, match));
  return true;
};

/** Reemplaza la coincidencia seleccionada y pasa a la siguiente; si no hay una seleccionada, solo la busca. */
export const replaceMatch = (text: string): Command => (state, dispatch) => {
  if (currentMatch(state) < 0) return findMatch(1)(state, dispatch);
  const { from, to } = state.selection;
  const tr = replaceText(state, from, to, text);
  const { query, matchCase } = fileKey.getState(state)!;
  const matches = findMatches(tr.doc, query, matchCase);
  const match = matches.find((m) => m.from >= from + text.length) ?? matches[0];
  dispatch?.(match ? select(tr, match) : tr);
  return true;
};

export const replaceAllMatches = (text: string): Command => (state, dispatch) => {
  const { matches } = fileKey.getState(state)!;
  if (!matches.length) return false;
  dispatch?.(closeHistory(meta(applyEdits(state, matches.map((m) => ({ ...m, text }))), { notice: { type: "replace", count: matches.length } })));
  return true;
};
