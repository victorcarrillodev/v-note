/**
 * Estado y dibujo de la vista de archivo completo: límites entre fragmentos, números de línea, plegado, separadores y búsqueda.
 * Los números salen de un contador de CSS: al insertar una línea no hay que redibujar las de abajo.
 */
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { isHistoryTransaction } from "prosemirror-history";
import type { Node as PMNode } from "prosemirror-model";
import { firstLineOf, lineIndexAt, linesOf, placeAt } from "./fileModel";

/** Lo que la vista anuncia: resultado de una acción sobre los fragmentos o por qué una tecla no hizo nada. Índices desde 0. */
export type FileNotice =
  | { readonly type: "split" | "join"; readonly total: number }
  | { readonly type: "move"; readonly from: number; readonly to: number; readonly total: number }
  | { readonly type: "replace"; readonly count: number }
  | { readonly type: "boundary" | "noComment" };

export interface FileMeta {
  /** La transacción cambia los fragmentos a propósito; sin esto, `filterTransaction` la rechaza. */
  readonly structure?: true;
  readonly notice?: FileNotice;
  readonly folds?: readonly number[];
  readonly drag?: FileDrag | null;
  readonly search?: { readonly query: string; readonly matchCase: boolean };
  /** Cambió una opción: volver a dibujar. */
  readonly redraw?: true;
}
/** Fragmento que se arrastra y lugar final que tendría al soltarlo. */
export interface FileDrag { readonly from: number; readonly to: number }

export interface FileState {
  /** Inicio (posición) de cada línea plegada. */
  readonly folds: readonly number[];
  readonly drag: FileDrag | null;
  readonly lines: DecorationSet;
  /** Número de cada línea con botón de plegar, en orden. */
  readonly foldLines: readonly number[];
  readonly query: string;
  readonly matchCase: boolean;
  readonly matches: readonly FileMatch[];
  readonly found: DecorationSet;
}
export interface FileMatch { readonly from: number; readonly to: number }

export const fileKey = new PluginKey<FileState>("vn-code-file");

export interface FileViewOptions {
  /** ¿Se pintan los separadores entre fragmentos? */
  readonly boundaries: () => boolean;
  readonly labels: { readonly fold: (line: number) => string; readonly unfold: (line: number) => string; readonly folded: (count: number) => string };
  /** Contenedor del separador de un fragmento, para que la interfaz pinte dentro; `null` al quitarlo. */
  readonly onSeparator: (key: string, host: HTMLElement | null) => void;
}

/** Región oculta de la línea plegada que empieza en `pos`; `null` si ahí ya no hay una línea que se pueda plegar. */
export function foldRange(doc: PMNode, pos: number): { from: number; to: number; count: number } | null {
  const { node, start } = placeAt(doc, pos);
  const lines = linesOf(node);
  const index = lineIndexAt(lines, pos - start);
  const line = lines[index]!;
  if (start + line.from !== pos || line.foldEnd === index) return null;
  return { from: start + line.to, to: start + lines[line.foldEnd]!.to, count: line.foldEnd - index };
}

/** Coincidencias dentro de cada fragmento (nunca cruzan un límite). */
export function findMatches(doc: PMNode, query: string, matchCase: boolean): FileMatch[] {
  if (!query) return [];
  const pattern = new RegExp(query.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"), matchCase ? "gu" : "giu");
  const out: FileMatch[] = [];
  doc.forEach((node, offset) => {
    for (const m of node.textContent.matchAll(pattern)) out.push({ from: offset + 1 + m.index, to: offset + 1 + m.index + m[0].length });
  });
  return out;
}

/** Límites intactos: los mismos fragmentos, en el mismo orden. */
const sameFragments = (a: PMNode, b: PMNode): boolean => a.childCount === b.childCount && a.children.every((n, i) => n.attrs.key === b.child(i).attrs.key);

export function fileStatePlugin(options: FileViewOptions): Plugin<FileState> {
  const { labels } = options;
  const lineAt = (view: EditorView, pos: number): number => {
    const { doc } = view.state;
    const { index, node, start } = placeAt(doc, pos);
    return firstLineOf(doc, index) + lineIndexAt(linesOf(node), pos - start) + 1;
  };
  const button = (view: EditorView, className: string, label: string, onClick: () => void): HTMLElement => {
    const b = view.dom.ownerDocument.createElement("button");
    b.type = "button";
    b.className = className;
    b.tabIndex = -1; // con teclado se pliega con su atajo; así Tab no pasa por cada línea
    b.setAttribute("aria-label", label);
    b.addEventListener("mousedown", (e) => e.preventDefault()); // sin mover el cursor ni quitar el foco al editor
    b.addEventListener("click", onClick);
    return b;
  };
  const number = (folded: boolean | null) => (view: EditorView, getPos: () => number | undefined): HTMLElement => {
    const el = view.dom.ownerDocument.createElement("span");
    el.className = "vn-line";
    if (folded === null) { el.setAttribute("aria-hidden", "true"); return el; }
    const label = folded ? labels.unfold : labels.fold;
    const toggle = button(view, "vn-fold", label(lineAt(view, getPos() ?? 1)), () => { const pos = getPos(); if (pos !== undefined) view.dispatch(foldTransaction(view.state, pos)); });
    toggle.setAttribute("aria-expanded", String(!folded));
    el.append(toggle);
    return el;
  };
  // Las mismas funciones siempre: ProseMirror compara los widgets por su función y así no los vuelve a crear.
  const [plain, foldable, folded] = [number(null), number(false), number(true)];
  const hosts = new Map<string, HTMLElement>();
  const separator = (key: string) => ({
    key,
    side: -1,
    stopEvent: () => true,
    ignoreSelection: true,
    toDOM: (view: EditorView): HTMLElement => {
      const host = view.dom.ownerDocument.createElement("div");
      host.className = "vn-fragment-bar";
      hosts.set(key, host);
      options.onSeparator(key, host);
      return host;
    },
    // Al mover un fragmento, el separador nuevo se crea antes de quitar el anterior: solo avisa si sigue siendo el suyo.
    destroy: (node: Node) => { if (hosts.get(key) === node) { hosts.delete(key); options.onSeparator(key, null); } },
  });

  const drawLines = (doc: PMNode, folds: readonly number[], drag: FileDrag | null): Pick<FileState, "lines" | "foldLines"> => {
    const decos: Decoration[] = [];
    const foldLines: number[] = [];
    let first = 1;
    const closed = new Set(folds);
    doc.forEach((node, offset, index) => {
      const start = offset + 1;
      if (doc.childCount > 1 && options.boundaries()) {
        const { toDOM, ...spec } = separator(String(node.attrs.key));
        decos.push(Decoration.widget(offset, toDOM, spec));
      }
      if (drag?.from === index) decos.push(Decoration.node(offset, offset + node.nodeSize, { class: "vn-fragment-dragged" }));
      else if (drag?.to === index) decos.push(Decoration.node(offset, offset + node.nodeSize, { class: drag.to > drag.from ? "vn-drop-after" : "vn-drop-before" }));
      const lines = linesOf(node);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const pos = start + line.from;
        const canFold = line.foldEnd > i;
        const isFolded = canFold && closed.has(pos);
        decos.push(Decoration.widget(pos, !canFold ? plain : isFolded ? folded : foldable, { side: -1 }));
        if (canFold) foldLines.push(first + i);
        if (!isFolded) continue;
        const count = line.foldEnd - i;
        decos.push(Decoration.widget(start + line.to, (view, getPos) => {
          const b = button(view, "vn-fold-count", labels.folded(count), () => { const at = getPos(); if (at !== undefined) view.dispatch(foldTransaction(view.state, lineStart(view.state.doc, at))); });
          b.textContent = labels.folded(count);
          b.style.counterIncrement = `vn-line ${count}`; // las líneas ocultas también cuentan
          return b;
        }, { side: 1, key: `folded-${count}` }));
        decos.push(Decoration.inline(start + line.to, start + lines[line.foldEnd]!.to, { class: "vn-folded" }));
        i = line.foldEnd;
      }
      first += lines.length;
    });
    return { lines: DecorationSet.create(doc, decos), foldLines };
  };

  return new Plugin<FileState>({
    key: fileKey,
    state: {
      init: (_, { doc }) => ({ folds: [], drag: null, ...drawLines(doc, [], null), query: "", matchCase: false, matches: [], found: DecorationSet.empty }),
      apply(tr, old, _prev, next) {
        const meta = tr.getMeta(fileKey) as FileMeta | undefined;
        const { doc } = tr;
        let folds = meta?.folds ?? old.folds;
        if (folds.length && (tr.docChanged || tr.selectionSet || meta?.folds)) {
          const { anchor, head } = next.selection;
          const kept = (tr.docChanged && !meta?.folds ? folds.map((p) => tr.mapping.map(p, -1)) : folds).filter((p) => {
            const r = foldRange(doc, p);
            return r && ![anchor, head].some((s) => s > r.from && s <= r.to); // el cursor dentro de lo plegado lo abre
          });
          if (kept.length !== folds.length || tr.docChanged) folds = [...new Set(kept)];
        }
        const drag = meta?.drag === undefined ? (tr.docChanged ? null : old.drag) : meta.drag;
        const search = meta?.search ?? old;
        const searched = tr.docChanged || meta?.search !== undefined;
        const matches = searched ? findMatches(doc, search.query, search.matchCase) : old.matches;
        return {
          folds,
          drag,
          ...(tr.docChanged || folds !== old.folds || drag !== old.drag || meta?.redraw ? drawLines(doc, folds, drag) : { lines: old.lines, foldLines: old.foldLines }),
          query: search.query,
          matchCase: search.matchCase,
          matches,
          found: searched ? DecorationSet.create(doc, matches.map((m) => Decoration.inline(m.from, m.to, { class: "vn-match" }))) : old.found,
        };
      },
    },
    // Red de seguridad para lo que llega del navegador (composición, teclado móvil, arrastre): nada une, borra ni crea fragmentos salvo sus comandos.
    filterTransaction: (tr, state) =>
      !tr.docChanged || (tr.getMeta(fileKey) as FileMeta | undefined)?.structure === true || isHistoryTransaction(tr) || sameFragments(state.doc, tr.doc),
    props: {
      decorations: (state) => fileKey.getState(state)?.lines,
    },
    view: () => ({
      update(view, prev) {
        // El número va dentro del nombre accesible y el widget no se vuelve a crear: se corrige aquí cuando cambian las líneas.
        if (view.state.doc === prev.doc || lineCount(view.state.doc) === lineCount(prev.doc)) return;
        const { foldLines } = fileKey.getState(view.state)!;
        view.dom.querySelectorAll<HTMLElement>(".vn-fold").forEach((b, i) =>
          b.setAttribute("aria-label", (b.getAttribute("aria-expanded") === "false" ? labels.unfold : labels.fold)(foldLines[i]!)));
      },
    }),
  });
}

export const matchesPlugin = (): Plugin => new Plugin({ props: { decorations: (state) => fileKey.getState(state)?.found } });

/** Línea del cursor y coincidencia actual: solo dependen de la selección, así moverse no redibuja lo demás. */
export const cursorPlugin = (): Plugin => new Plugin({
  props: {
    decorations(state) {
      const { doc, selection } = state;
      const match = currentMatch(state);
      const decos = [
        ...(selection.empty ? [Decoration.widget(lineStart(doc, selection.head), activeLine, { side: -2 })] : []),
        ...(match >= 0 ? [Decoration.inline(selection.from, selection.to, { class: "vn-match-current" })] : []),
      ];
      return DecorationSet.create(doc, decos);
    },
  },
});
const activeLine = (view: EditorView): HTMLElement => {
  const el = view.dom.ownerDocument.createElement("span");
  el.className = "vn-line-active";
  return el;
};

export const lineCount = (doc: PMNode): number => firstLineOf(doc, doc.childCount);

export function lineStart(doc: PMNode, pos: number): number {
  const { node, start } = placeAt(doc, pos);
  const lines = linesOf(node);
  return start + lines[lineIndexAt(lines, pos - start)]!.from;
}

/** Índice de la coincidencia seleccionada, o -1. */
export function currentMatch(state: EditorState): number {
  const { from, to } = state.selection;
  return from === to ? -1 : (fileKey.getState(state)?.matches.findIndex((m) => m.from === from && m.to === to) ?? -1);
}

/** Pliega o abre la línea que empieza en `pos`; si el cursor quedaría oculto, pasa al final de esa línea. */
export function foldTransaction(state: EditorState, pos: number): Transaction {
  const { folds } = fileKey.getState(state)!;
  const tr = state.tr;
  if (folds.includes(pos)) return tr.setMeta(fileKey, { folds: folds.filter((p) => p !== pos) } satisfies FileMeta);
  const range = foldRange(state.doc, pos);
  if (!range) return tr;
  const { anchor, head } = state.selection;
  if ([anchor, head].some((p) => p > range.from && p <= range.to)) tr.setSelection(TextSelection.create(tr.doc, range.from));
  return tr.setMeta(fileKey, { folds: [...folds, pos] } satisfies FileMeta);
}
