/** Documento de la vista de archivo completo: un nodo `codeBlock` por fragmento. Sin DOM ni comandos: esquema, conversión y posiciones. */
import { Fragment, Schema, type Node as PMNode } from "prosemirror-model";
import type { CodeFile, CodeFragment } from "@vnote/modules/content";

export interface FileFragment extends CodeFragment { /** Oculto en la página (RF-55); en la vista solo se informa. */ readonly hidden?: boolean }

/** Versión de la página de la que parten los cambios: su contenido en la vista y el archivo tal como estaba. */
export interface FileBase { readonly content: Fragment; readonly opened: CodeFile | undefined }
export const baseOf = (doc: PMNode): FileBase => doc.attrs.base as FileBase;

export const fileSchema = new Schema({
  nodes: {
    // `base` (`FileBase`) va en el documento para que «Recargar» la cambie, la deshaga y la rehaga junto con el texto.
    doc: { content: "codeBlock+", attrs: { base: { default: null } } },
    codeBlock: {
      content: "text*",
      code: true,
      isolating: true,
      // `key` identifica al fragmento mientras la vista está abierta, también al nuevo, que aún no tiene `id` de bloque.
      attrs: { id: { default: null }, key: { default: "" }, hidden: { default: false }, language: { default: "text" } },
      toDOM: (node) => ["pre", { "data-code-content": "", "data-fragment": String(node.attrs.key) }, ["code", 0]],
    },
    text: {},
  },
});

let created = 0;
export const newKey = (): string => `new-${++created}`;

export function fileDoc(fragments: readonly FileFragment[], language: string, opened?: CodeFile): PMNode {
  const list: readonly FileFragment[] = fragments.length ? fragments : [{ id: null, text: "" }];
  const content = Fragment.from(list.map(({ id, text, hidden = false }) =>
    fileSchema.node("codeBlock", { id, key: id ?? newKey(), hidden, language }, text ? fileSchema.text(text) : undefined)));
  return fileSchema.node("doc", { base: { content, opened } satisfies FileBase }, content);
}

export const docFragments = (doc: PMNode): CodeFragment[] => doc.children.map((n) => ({ id: n.attrs.id as string | null, text: n.textContent }));

export interface Line {
  /** Desplazamientos dentro del fragmento, sin el salto de línea. */
  readonly from: number;
  readonly to: number;
  /** Última línea que se oculta al plegar esta; igual a su propio índice si no se puede plegar. */
  readonly foldEnd: number;
}

/** Ancho de la sangría, o -1 si la línea está en blanco. */
function indentOf(text: string, from: number, to: number): number {
  let width = 0;
  for (let i = from; i < to; i++) {
    const c = text[i];
    if (c === "\t") width += 4;
    else if (c === " ") width++;
    else return c === "\r" && i === to - 1 ? -1 : width;
  }
  return -1;
}

const cache = new WeakMap<PMNode, readonly Line[]>();

/** Líneas de un fragmento. Se guarda por nodo: al escribir solo se recalcula el fragmento que cambió. */
export function linesOf(node: PMNode): readonly Line[] {
  const hit = cache.get(node);
  if (hit) return hit;
  const text = node.textContent;
  const lines: { from: number; to: number; foldEnd: number }[] = [];
  const open: { index: number; indent: number }[] = []; // líneas cuya región sangrada sigue abierta
  let last = -1; // última línea con texto
  const close = (indent: number) => { while (open.length && open.at(-1)!.indent >= indent) lines[open.pop()!.index]!.foldEnd = last; };
  for (let from = 0; from <= text.length;) {
    const end = text.indexOf("\n", from);
    const to = end < 0 ? text.length : end;
    const index = lines.push({ from, to, foldEnd: lines.length }) - 1;
    const indent = indentOf(text, from, to);
    if (indent >= 0) { close(indent); open.push({ index, indent }); last = index; }
    from = to + 1;
  }
  close(-1);
  cache.set(node, lines);
  return lines;
}

/** Índice de la línea que contiene un desplazamiento del fragmento (búsqueda binaria). */
export function lineIndexAt(lines: readonly Line[], offset: number): number {
  let low = 0;
  let high = lines.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (lines[mid]!.from <= offset) low = mid;
    else high = mid - 1;
  }
  return low;
}

export interface Place {
  readonly index: number;
  readonly node: PMNode;
  /** Posición del documento donde empieza el texto del fragmento. */
  readonly start: number;
}

/** Fragmento que contiene una posición; en un límite entre nodos, el siguiente (o el último). */
export function placeAt(doc: PMNode, pos: number): Place {
  const index = Math.min(doc.resolve(pos).index(0), doc.childCount - 1);
  return placeOf(doc, index);
}

export function placeOf(doc: PMNode, index: number): Place {
  let start = 1;
  for (let i = 0; i < index; i++) start += doc.child(i).nodeSize;
  return { index, node: doc.child(index), start };
}

/** Línea (desde 0) del archivo completo en la que empieza un fragmento. */
export function firstLineOf(doc: PMNode, index: number): number {
  let n = 0;
  for (let i = 0; i < index; i++) n += linesOf(doc.child(i)).length;
  return n;
}
