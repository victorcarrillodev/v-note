/**
 * Plugin de ProseMirror que subraya los hallazgos ortográficos con decoraciones (el documento no cambia).
 * Solo conoce una función `check(texto)`; el motor, los idiomas y el diccionario personal quedan fuera.
 */
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import type { Misspelling, SpellKind } from "../application/checkText";
import { autoCorrectWord } from "../domain/autoCorrect";
import { createReviewCache } from "../application/reviewCache";

export interface SpellHit {
  text: string;
  from: number;
  to: number;
  x: number;
  y: number;
  above?: boolean;
  kind?: SpellKind;
  suggestions?: string[];
}

export interface SpellError {
  text: string;
  from: number;
  to: number;
  kind?: SpellKind;
  suggestions?: string[];
  isError?: boolean;
}

export interface SpellPluginOptions {
  check: (text: string) => Promise<Misspelling[]>;
  /** Para bloques de código: deja solo el texto a revisar (misma longitud). Sin esto, el código no se revisa. */
  maskCode?: (text: string, language: string) => string;
  onMisspelledMenu: (hit: SpellHit) => void;
  debounceMs?: number;
  /** Si devuelve true, al escribir un separador se corrige la palabra anterior (lista segura). */
  autoCorrect?: () => boolean;
}

type Cache = ReturnType<typeof createReviewCache>;
export const spellKey = new PluginKey<{ cache: Cache }>("vn-spell");

interface Block { start: number; text: string }

// Cada nodo inline sin texto (mención, fórmula…) ocupa 1 en ProseMirror y 1 carácter aquí: los rangos coinciden.
function blocksOf(doc: PMNode, maskCode: SpellPluginOptions["maskCode"]): Block[] {
  const out: Block[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const raw = node.textBetween(0, node.content.size, undefined, "￼");
    const text = node.type.spec.code ? (maskCode ? maskCode(raw, String(node.attrs.language ?? "text")) : "") : raw;
    if (text.trim()) out.push({ start: pos + 1, text });
    return false;
  });
  return out;
}

/** Todos los hallazgos del documento (incluye palabras en inglés permitidas para el panel de revisión). */
export function collectFindings(state: EditorState): SpellError[] {
  const cache = spellKey.getState(state)?.cache;
  const maskCode = (spellKey.get(state)?.spec as { maskCode?: SpellPluginOptions["maskCode"] } | undefined)?.maskCode;
  if (!cache) return [];
  return blocksOf(state.doc, maskCode).flatMap((b) =>
    (cache.get(b.text) ?? []).map((m) => ({
      text: m.text,
      from: b.start + m.start,
      to: b.start + m.end,
      ...(m.kind ? { kind: m.kind } : {}),
      ...(m.suggestions ? { suggestions: m.suggestions } : {}),
      ...(m.isError !== undefined ? { isError: m.isError } : {}),
    })));
}

/** Solo los hallazgos marcados como error en el editor (excluye inglés permitido). */
export function collectErrors(state: EditorState): SpellError[] {
  return collectFindings(state).filter((e) => e.isError !== false);
}

export function refreshSpell(view: EditorView): void {
  spellKey.getState(view.state)?.cache.clear();
  view.dispatch(view.state.tr.setMeta(spellKey, "refresh"));
}

function classForKind(kind?: SpellKind): string {
  if (kind === "doubt" || kind === "joined" || kind === "repeated" || kind === "grammar") return "vn-spell-doubt";
  if (kind === "question" || kind === "spacing" || kind === "capital") return "vn-spell-question";
  return "vn-misspelled";
}

export function spellPlugin(opts: SpellPluginOptions): Plugin {
  let current: EditorView | null = null;
  const cache = createReviewCache({
    check: opts.check,
    ...(opts.debounceMs !== undefined ? { debounceMs: opts.debounceMs } : {}),
    onReady: () => current?.dispatch(current.state.tr.setMeta(spellKey, "refresh")),
  });
  const sync = (state: EditorState) => cache.sync(blocksOf(state.doc, opts.maskCode).map((b) => b.text));

  return new Plugin({
    key: spellKey,
    // `maskCode` viaja en spec para que `collectErrors` use el mismo enmascarado.
    ...({ maskCode: opts.maskCode } as object),
    state: { init: () => ({ cache }), apply: (_tr, value) => value },
    view(view) {
      current = view;
      sync(view.state);
      return { update: (v) => sync(v.state), destroy: () => { cache.dispose(); current = null; } };
    },
    props: {
      handleTextInput: (view, from, to, text) => {
        if (!opts.autoCorrect?.() || !/^[\s.,;:!?]$/.test(text)) return false;
        const $from = view.state.doc.resolve(from);
        if ($from.parent.type.spec.code) return false;
        const word = /[\p{L}]+$/u.exec($from.parent.textBetween(0, $from.parentOffset, undefined, "￼"))?.[0];
        const fix = word && autoCorrectWord(word);
        if (!word || !fix) return false;
        view.dispatch(view.state.tr.insertText(fix, from - word.length, from).insertText(text, from - word.length + fix.length, to - word.length + fix.length));
        return true;
      },
      // shortcut: se recalcula en cada transacción (lookups en caché); si una página enorme lo siente, memoizar por doc.
      decorations: (state) => DecorationSet.create(
        state.doc,
        collectErrors(state).map((e) => Decoration.inline(e.from, e.to, { class: classForKind(e.kind) })),
      ),
      handleDOMEvents: {
        contextmenu: (view, event) => {
          const e = event as MouseEvent;
          const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
          const hit = at && collectErrors(view.state).find((x) => at.pos >= x.from && at.pos <= x.to);
          if (!hit) return false;
          e.preventDefault();
          opts.onMisspelledMenu({ ...hit, x: e.clientX, y: e.clientY });
          return true;
        },
        // Clic normal sobre un error: las sugerencias salen ancladas encima de la palabra.
        click: (view, event) => {
          const e = event as MouseEvent;
          if (!view.state.selection.empty || e.button !== 0) return false;
          const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
          const hit = at && collectErrors(view.state).find((x) => at.pos >= x.from && at.pos <= x.to);
          if (!hit) return false;
          const box = view.coordsAtPos(hit.from);
          opts.onMisspelledMenu({ ...hit, x: box.left, y: box.top, above: true });
          return false; // el clic sigue su curso (mueve el cursor)
        },
      },
    },
  });
}
