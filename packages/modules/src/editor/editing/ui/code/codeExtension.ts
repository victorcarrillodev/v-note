/**
 * Extensión de ProseMirror para los bloques de código: resaltado por gramática (decoraciones, el texto no cambia)
 * y autocompletado con una lista flotante. El contenido sigue siendo texto plano del documento (Yjs, exportación y
 * búsqueda no cambian).
 */
import { createExtension } from "@blocknote/core";
import { Plugin, PluginKey, TextSelection, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import { completionsFor, type Completion } from "./complete";
import { ensureLanguage, isReady, tokenize, type Token } from "./tokenize";
import { findLanguage } from "./languages";
import { backspaceEdit, enterEdit, typedEdit, type Edit } from "./pairs";

const BLOCK = "codeBlock";
const key = new PluginKey<DecorationSet>("vn-code");
const cache = new WeakMap<PMNode, { lang: string; tokens: Token[] }>();

function tokensOf(node: PMNode): Token[] {
  const lang = String(node.attrs.language ?? "text");
  const hit = cache.get(node);
  if (hit && hit.lang === lang) return hit.tokens;
  const text = node.textContent;
  const tokens = text.length === node.content.size ? tokenize(text, lang) : [];
  // Solo se guarda si la gramática ya estaba lista; si no, se vuelve a calcular al cargarla.
  if (isReady(findLanguage(lang))) cache.set(node, { lang, tokens });
  return tokens;
}

function decorate(doc: PMNode, request: (lang: string) => void): DecorationSet {
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== BLOCK) return true;
    const lang = String(node.attrs.language ?? "text");
    if (!isReady(findLanguage(lang))) request(lang);
    for (const t of tokensOf(node)) decos.push(Decoration.inline(pos + 1 + t.from, pos + 1 + t.to, { class: t.cls }));
    return false;
  });
  return DecorationSet.create(doc, decos);
}

/** Bloque de código donde está el cursor (sin selección), con el texto y el cursor relativo. */
function cursorInCode(state: EditorState): { node: PMNode; start: number; offset: number } | null {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== BLOCK) return null;
  return { node: $from.parent, start: $from.start(), offset: $from.parentOffset };
}

let popups = 0;

class Popup {
  private el: HTMLDivElement | null = null;
  private owner: HTMLElement | null = null;
  private readonly id = `vn-code-complete-${++popups}`;
  items: Completion[] = [];
  index = 0;
  constructor(private readonly label: string) {}
  get open(): boolean { return this.el !== null; }
  show(view: EditorView, items: Completion[], at: number, onPick: (i: number) => void): void {
    this.items = items;
    this.index = Math.min(this.index, items.length - 1);
    const doc = view.dom.ownerDocument;
    if (!this.el) {
      this.el = doc.createElement("div");
      this.el.className = "vn-code-complete";
      this.el.setAttribute("role", "listbox");
      this.el.setAttribute("aria-label", this.label);
      this.el.id = this.id;
      // Dentro de un diálogo modal: fuera de él no recibiría clics y pulsarla contaría como clic exterior.
      (view.dom.closest("[role=dialog]") ?? doc.body).appendChild(this.el);
      this.owner = view.dom;
      this.owner.setAttribute("aria-controls", this.id);
    }
    const rect = view.coordsAtPos(at);
    this.el.style.left = `${Math.round(rect.left)}px`;
    this.el.style.top = `${Math.round(rect.bottom + 4)}px`;
    this.el.replaceChildren(...items.map((it, i) => {
      const row = doc.createElement("div");
      row.setAttribute("role", "option");
      row.id = `${this.id}-${i}`;
      row.className = "vn-code-complete-item";
      row.dataset.kind = it.kind;
      row.textContent = it.label;
      row.addEventListener("mousedown", (e) => { e.preventDefault(); onPick(i); });
      return row;
    }));
    this.mark();
  }
  move(delta: number): void {
    if (!this.el) return;
    this.index = (this.index + delta + this.items.length) % this.items.length;
    this.mark();
  }
  private mark(): void {
    this.el?.querySelectorAll("[role=option]").forEach((n, i) => n.setAttribute("aria-selected", String(i === this.index)));
    this.el?.children[this.index]?.scrollIntoView?.({ block: "nearest" });
    this.owner?.setAttribute("aria-activedescendant", `${this.id}-${this.index}`);
  }
  hide(): void {
    this.el?.remove();
    this.owner?.removeAttribute("aria-activedescendant");
    this.owner?.removeAttribute("aria-controls");
    this.el = this.owner = null;
    this.index = 0;
  }
}

export interface CodePluginOptions {
  /** Sangría que agrega Enter tras abrir un bloque; por defecto, dos espacios. */
  readonly indentUnit?: () => string;
  /** El documento es un solo archivo: también sugiere los nombres de los demás bloques. */
  readonly wholeDocument?: boolean;
}

/** Plugin de resaltado, autocompletado y pares; `label` es el nombre accesible de la lista de sugerencias (texto de la interfaz). */
export function codePlugin(label: string, options: CodePluginOptions = {}): { plugin: Plugin; closeCompletions: () => boolean } {
  const popup = new Popup(label);
  let dismissedAt = -1;
  let explicit = false;
  let viewRef: EditorView | null = null;
  // Pide cargar la gramática y, al llegar, vuelve a pintar los bloques de ese lenguaje.
  const request = (lang: string): void => {
    void ensureLanguage(lang).then(() => { const v = viewRef; if (v && v.dom.isConnected) v.dispatch(v.state.tr.setMeta(key, true)); });
  };

  const refresh = (view: EditorView): void => {
    const cur = cursorInCode(view.state);
    if (!cur) return popup.hide();
    const abs = cur.start + cur.offset;
    if (dismissedAt === abs) return popup.hide();
    const { doc } = view.state;
    const before = options.wholeDocument ? `${doc.textBetween(0, cur.start, "\n")}\n` : "";
    const after = options.wholeDocument ? `\n${doc.textBetween(cur.start + cur.node.content.size, doc.content.size, "\n")}` : "";
    const items = completionsFor(langOf(cur.node), before + cur.node.textContent + after, before.length + cur.offset, explicit);
    if (items.length === 0) return popup.hide();
    popup.show(view, items, abs, (i) => accept(view, i));
  };

  const accept = (view: EditorView, i: number): void => {
    const cur = cursorInCode(view.state);
    const item = popup.items[i];
    if (!cur || !item) return popup.hide();
    const abs = cur.start + cur.offset;
    popup.hide();
    view.dispatch(view.state.tr.insertText(item.label, abs - item.replace, abs));
    view.focus();
  };

  /** Aplica una edición relativa al bloque (texto + cursor) como una sola transacción. */
  const apply = (view: EditorView, start: number, e: Edit): true => {
    const tr = view.state.tr.insertText(e.text, start + e.from, start + e.to);
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, start + e.cursor)).scrollIntoView());
    return true;
  };
  const langOf = (node: PMNode): string => String(node.attrs.language ?? "text");

  /** Salto de línea en el bloque de código del cursor o de la selección, con la sangría que corresponda. */
  const newLine = (view: EditorView): boolean => {
    const { $from, $to, empty } = view.state.selection;
    if ($from.parent.type.name !== BLOCK || !$from.sameParent($to)) return false;
    const from = $from.parentOffset;
    const smart = empty ? enterEdit($from.parent.textContent, from, langOf($from.parent), options.indentUnit?.()) : null;
    popup.hide();
    return apply(view, $from.start(), smart ?? { from, to: $to.parentOffset, text: "\n", cursor: from + 1 });
  };

  /** Cierra la lista de sugerencias; `true` si estaba abierta. */
  const closeCompletions = (): boolean => {
    if (!popup.open) return false;
    const cur = viewRef && cursorInCode(viewRef.state);
    dismissedAt = cur ? cur.start + cur.offset : -1;
    popup.hide();
    return true;
  };

  const plugin = new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => decorate(state.doc, request),
      apply: (tr, old) => (tr.docChanged || tr.getMeta(key) ? decorate(tr.doc, request) : old),
    },
    props: {
      decorations: (state) => key.getState(state),
      handleTextInput(view, from, to, text) {
        const $f = view.state.doc.resolve(from);
        if ($f.parent.type.name !== BLOCK || !view.state.doc.resolve(to).sameParent($f)) return false;
        const start = $f.start();
        const e = typedEdit($f.parent.textContent, from - start, to - start, text, langOf($f.parent));
        return e ? apply(view, start, e) : false;
      },
      handleKeyDown(view, event) {
        // Enter y Ctrl/⌘+Enter siempre saltan de línea dentro del bloque (sin esto el editor crea un bloque nuevo debajo).
        // Con la lista de sugerencias abierta, Enter sin modificador sigue aceptando la sugerencia.
        const mod = event.ctrlKey || event.metaKey;
        if (event.key === "Enter" && !event.shiftKey && !event.altKey && !event.isComposing && (mod || !popup.open) && newLine(view)) return true;
        if (event.key === " " && (event.ctrlKey || event.metaKey) && !event.altKey && !event.getModifierState?.("AltGraph") && cursorInCode(view.state)) {
          explicit = true; dismissedAt = -1; refresh(view); explicit = false;
          return popup.open;
        }
        if (!popup.open) {
          const cur = cursorInCode(view.state);
          if (!cur || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
          const text = cur.node.textContent;
          const e = event.key === "Backspace" ? backspaceEdit(text, cur.offset, langOf(cur.node)) : null;
          return e ? apply(view, cur.start, e) : false;
        }
        if (event.key === "ArrowDown") { popup.move(1); return true; }
        if (event.key === "ArrowUp") { popup.move(-1); return true; }
        if (event.key === "Enter" || event.key === "Tab") { accept(view, popup.index); return true; }
        return event.key === "Escape" && closeCompletions();
      },
      handleDOMEvents: {
        blur: () => { popup.hide(); return false; },
        // Tab con la lista abierta completa la sugerencia; va aquí (antes que cualquier handleKeyDown) para que la sangría de bloques no se adelante.
        keydown: (view, event) => {
          if (event.key !== "Tab" || !popup.open || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
          event.preventDefault();
          accept(view, popup.index);
          return true;
        },
      },
    },
    view(view) {
      viewRef = view;
      return {
        update(v, prev) {
          if (v.state.doc !== prev.doc) { dismissedAt = -1; refresh(v); }
          else if (!v.state.selection.eq(prev.selection)) popup.hide();
        },
        destroy() { popup.hide(); viewRef = null; },
      };
    },
  });

  return { plugin, closeCompletions };
}

/** La extensión de los bloques de código de la página. */
export const codeExtension = (label: string) => createExtension({ key: "vnCode", prosemirrorPlugins: [codePlugin(label).plugin] });
