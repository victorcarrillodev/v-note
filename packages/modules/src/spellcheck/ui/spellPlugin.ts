/**
 * Plugin de ProseMirror que subraya los hallazgos ortográficos con decoraciones (el documento no cambia).
 * Solo conoce una función `check(texto)`; el motor, los idiomas y el diccionario personal quedan fuera.
 */
import { Plugin, PluginKey, TextSelection, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import type { Misspelling, SpellKind } from "../application/checkText";
import { resolveAutoCorrect } from "../domain/autoCorrect";
import type { Language } from "../domain/languages";
import { isEnglishLang } from "../domain/spellSettings";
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
  blockOffset?: number;
}

export interface SpellError {
  text: string;
  from: number;
  to: number;
  kind?: SpellKind;
  suggestions?: string[];
  isError?: boolean;
  blockOffset?: number;
}

export interface SpellPluginOptions {
  check: (text: string, opts?: { allowBlockStart?: boolean; forceLang?: "es" | "en" }) => Promise<Misspelling[]>;
  /** Para bloques de código: deja solo el texto a revisar (misma longitud). Sin esto, el código no se revisa. */
  maskCode?: (text: string, language: string) => string;
  onMisspelledMenu: (hit: SpellHit) => void;
  debounceMs?: number;
  /** Si devuelve true, al escribir un separador se autocorrige la palabra anterior (lista segura + mayúscula inicial). */
  autoCorrect?: () => boolean;
  primaryLang?: () => Language | null;
  isAutoCorrectSuppressed?: (word: string) => boolean;
  onAutoCorrectRevert?: (word: string) => void;
  blockMode?: (blockId: string) => "off" | "es" | "en" | undefined;
}

interface LastAutoCorrect {
  from: number;
  to: number;
  original: string;
  replacement: string;
  separator: string;
  wordKey: string;
}

interface PluginState {
  cache: Cache;
  lastAutoCorrect: LastAutoCorrect | null;
  typingPos: number | null;
  grammarHoldBlockPos: number | null;
}

type Cache = ReturnType<typeof createReviewCache>;
export const spellKey = new PluginKey<PluginState>("vn-spell");

const BLOCK_START_PREFIX = "\u0001";
const FORCE_ES_PREFIX = "\u0002es:";
const FORCE_EN_PREFIX = "\u0002en:";
const GRAMMAR_HOLD_MS = 800;
const GRAMMAR_KINDS = new Set<SpellKind>(["grammar", "question", "doubt", "capital", "spacing", "repeated"]);

interface Block {
  start: number;
  text: string;
  key: string;
  allowBlockStart: boolean;
}

function blockIdAt($pos: ReturnType<EditorState["doc"]["resolve"]>): string | undefined {
  for (let d = $pos.depth; d >= 0; d--) {
    const n = $pos.node(d);
    if (n.type.name === "blockContainer" && typeof n.attrs.id === "string") return n.attrs.id;
  }
  return typeof $pos.parent.attrs.id === "string" ? $pos.parent.attrs.id : undefined;
}

function isInTable($pos: ReturnType<EditorState["doc"]["resolve"]>): boolean {
  for (let d = $pos.depth; d >= 0; d--) {
    const name = $pos.node(d).type.name;
    if (name === "tableCell" || name === "tableHeader" || name === "table") return true;
  }
  return false;
}

// Cada nodo inline sin texto (mención, fórmula…) ocupa 1 en ProseMirror y 1 carácter aquí: los rangos coinciden.
function blocksOf(
  doc: PMNode,
  maskCode: SpellPluginOptions["maskCode"],
  blockMode?: SpellPluginOptions["blockMode"],
): Block[] {
  const out: Block[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const raw = node.textBetween(0, node.content.size, undefined, "￼");
    const text = node.type.spec.code ? (maskCode ? maskCode(raw, String(node.attrs.language ?? "text")) : "") : raw;
    if (text.trim()) {
      const $pos = doc.resolve(pos + 1);
      const id = blockIdAt($pos);
      const mode = id ? blockMode?.(id) : undefined;
      if (mode === "off") return false;
      const allowBlockStart = node.type.name === "paragraph" && !isInTable($pos);
      const modePrefix = mode === "es" ? FORCE_ES_PREFIX : mode === "en" ? FORCE_EN_PREFIX : "";
      const key = `${modePrefix}${allowBlockStart ? BLOCK_START_PREFIX : ""}${text}`;
      out.push({ start: pos + 1, text, key, allowBlockStart });
    }
    return false;
  });
  return out;
}

/** Todos los hallazgos del documento (incluye palabras en inglés permitidas para el panel de revisión). */
export function collectFindings(state: EditorState): SpellError[] {
  const cache = spellKey.getState(state)?.cache;
  const spec = spellKey.get(state)?.spec as { maskCode?: SpellPluginOptions["maskCode"]; blockMode?: SpellPluginOptions["blockMode"] } | undefined;
  if (!cache) return [];
  return blocksOf(state.doc, spec?.maskCode, spec?.blockMode).flatMap((b) =>
    (cache.get(b.key) ?? []).map((m) => ({
      text: m.text,
      from: b.start + m.start,
      to: b.start + m.end,
      blockOffset: m.start,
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

/** Clase visual por tipo: rojo (ortografía/pegadas), azul (gramática/puntuación/mayúsculas/espacios/repetidas), gris punteado (dudas/estilo). */
export function classForSpellKind(kind?: SpellKind): string {
  if (kind === "doubt") return "vn-spell-doubt";
  if (kind === "grammar" || kind === "question" || kind === "spacing" || kind === "capital" || kind === "repeated") {
    return "vn-spell-question";
  }
  return "vn-misspelled";
}

function visibleErrors(state: EditorState): SpellError[] {
  const ps = spellKey.getState(state);
  const errs = collectErrors(state);
  if (!ps) return errs;
  const { typingPos, grammarHoldBlockPos } = ps;
  return errs.filter((e) => {
    if (typingPos !== null && typingPos >= e.from && typingPos <= e.to) return false;
    if (grammarHoldBlockPos !== null && e.blockOffset !== undefined && e.kind && GRAMMAR_KINDS.has(e.kind)) {
      const blockStart = e.from - e.blockOffset;
      if (blockStart === grammarHoldBlockPos) return false;
    }
    return true;
  });
}

export function spellPlugin(opts: SpellPluginOptions): Plugin {
  let current: EditorView | null = null;
  let grammarTimer: ReturnType<typeof setTimeout> | undefined;
  const useGrammarHold = opts.debounceMs === undefined;

  const cache = createReviewCache({
    check: (key) => {
      let rest = key;
      let forceLang: "es" | "en" | undefined;
      if (rest.startsWith(FORCE_ES_PREFIX)) { forceLang = "es"; rest = rest.slice(FORCE_ES_PREFIX.length); }
      else if (rest.startsWith(FORCE_EN_PREFIX)) { forceLang = "en"; rest = rest.slice(FORCE_EN_PREFIX.length); }
      const allowBlockStart = rest.startsWith(BLOCK_START_PREFIX);
      if (allowBlockStart) rest = rest.slice(1);
      if (forceLang || allowBlockStart) {
        return opts.check(rest, {
          ...(allowBlockStart ? { allowBlockStart: true } : {}),
          ...(forceLang ? { forceLang } : {}),
        });
      }
      return opts.check(rest);
    },
    debounceMs: opts.debounceMs ?? 200,
    onReady: () => current?.dispatch(current.state.tr.setMeta(spellKey, "refresh")),
  });
  const sync = (state: EditorState) => cache.sync(blocksOf(state.doc, opts.maskCode, opts.blockMode).map((b) => b.key));

  const scheduleGrammarRelease = () => {
    clearTimeout(grammarTimer);
    grammarTimer = setTimeout(() => {
      grammarTimer = undefined;
      current?.dispatch(current.state.tr.setMeta(spellKey, { releaseGrammar: true }));
    }, GRAMMAR_HOLD_MS);
  };

  return new Plugin({
    key: spellKey,
    // `maskCode` y `blockMode` viajan en spec para que `collectErrors` use el mismo enmascarado y overrides.
    ...({ maskCode: opts.maskCode, blockMode: opts.blockMode } as object),
    state: {
      init: (): PluginState => ({
        cache,
        lastAutoCorrect: null,
        typingPos: null,
        grammarHoldBlockPos: null,
      }),
      apply: (tr, value, _oldState, newState): PluginState => {
        const meta = tr.getMeta(spellKey) as unknown;
        let lastAutoCorrect = value.lastAutoCorrect;
        let typingPos = value.typingPos;
        let grammarHoldBlockPos = value.grammarHoldBlockPos;

        if (meta && typeof meta === "object") {
          if ("lastAutoCorrect" in meta) {
            lastAutoCorrect = (meta as { lastAutoCorrect: LastAutoCorrect | null }).lastAutoCorrect;
          }
          if ("releaseGrammar" in meta) {
            grammarHoldBlockPos = null;
          }
        } else if (meta === "refresh" || meta === "idle") {
          if (meta === "idle") typingPos = null;
        } else if (lastAutoCorrect && (tr.docChanged || tr.selectionSet)) {
          lastAutoCorrect = null;
        }

        if (tr.docChanged) {
          if (newState.selection.empty) {
            const $head = newState.selection.$head;
            const prevChar = $head.parentOffset > 0
              ? $head.parent.textBetween($head.parentOffset - 1, $head.parentOffset)
              : "";
            typingPos = /[\p{L}\p{N}_'’]/u.test(prevChar) ? newState.selection.from : null;
            if (useGrammarHold) {
              const before = $head.parent.textBetween(0, $head.parentOffset, undefined, "￼");
              const sentenceClosed = /[.!?…]\s*$/u.test(before);
              grammarHoldBlockPos = sentenceClosed ? null : $head.start();
            }
          } else {
            typingPos = null;
          }
        } else if (tr.selectionSet) {
          typingPos = null;
        }

        return { cache: value.cache, lastAutoCorrect, typingPos, grammarHoldBlockPos };
      },
    },
    view(view) {
      current = view;
      sync(view.state);
      return {
        update: (v, prev) => {
          sync(v.state);
          if (useGrammarHold && v.state.doc !== prev.doc) {
            const hold = spellKey.getState(v.state)?.grammarHoldBlockPos ?? null;
            if (hold !== null) scheduleGrammarRelease();
            else { clearTimeout(grammarTimer); grammarTimer = undefined; }
          }
        },
        destroy: () => {
          clearTimeout(grammarTimer);
          grammarTimer = undefined;
          cache.dispose();
          current = null;
        },
      };
    },
    props: {
      handleKeyDown: (view, event) => {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key === ".") {
          if (!view.state.selection.empty) return false;
          const pos = view.state.selection.from;
          const hit = collectErrors(view.state).find((x) => pos >= x.from && pos <= x.to);
          if (!hit) return false;
          event.preventDefault();
          const box = view.coordsAtPos(hit.from);
          opts.onMisspelledMenu({ ...hit, x: box.left, y: box.top, above: true });
          return true;
        }
        if (event.key === "Backspace" && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const last = spellKey.getState(view.state)?.lastAutoCorrect;
          if (!last || !view.state.selection.empty || view.state.selection.from !== last.to) return false;
          if (last.from < 0 || last.to > view.state.doc.content.size) return false;
          if (view.state.doc.textBetween(last.from, last.to, undefined, "￼") !== last.replacement + last.separator) return false;
          event.preventDefault();
          const tr = view.state.tr.insertText(last.original + last.separator, last.from, last.to);
          tr.setSelection(TextSelection.create(tr.doc, last.from + last.original.length + last.separator.length));
          tr.setMeta(spellKey, { lastAutoCorrect: null });
          view.dispatch(tr);
          opts.onAutoCorrectRevert?.(last.wordKey);
          return true;
        }
        return false;
      },
      handleTextInput: (view, from, to, text) => {
        if (!opts.autoCorrect?.() || from !== to || !/^[\s.,;:!?]$/.test(text)) return false;
        const $from = view.state.doc.resolve(from);
        if ($from.parent.type.spec.code) return false;
        const bId = blockIdAt($from);
        const bMode = bId ? opts.blockMode?.(bId) : undefined;
        if (bMode === "off") return false;
        const inInlineCode = $from.marks().some((m) => m.type.name === "code")
          || Boolean(view.state.storedMarks?.some((m) => m.type.name === "code"));
        if (inInlineCode) return false;

        const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
        const match = /[\p{L}]+$/u.exec(textBefore);
        if (!match) return false;
        const word = match[0];
        const beforeWord = textBefore.slice(0, match.index);
        const allowBlockStart = $from.parent.type.name === "paragraph" && !isInTable($from);
        const primary = opts.primaryLang?.() ?? null;
        const primaryIsEnglish = bMode === "en" ? true : bMode === "es" ? false : (primary !== null && isEnglishLang(primary));

        const res = resolveAutoCorrect({
          word,
          beforeWord,
          separator: text,
          allowBlockStart,
          primaryIsEnglish,
          ...(opts.isAutoCorrectSuppressed ? { isSuppressed: opts.isAutoCorrectSuppressed } : {}),
        });
        if (!res) return false;

        const start = from - word.length;
        const end = start + res.replacement.length + text.length;
        const tr = view.state.tr.insertText(res.replacement + text, start, to);
        tr.setSelection(TextSelection.create(tr.doc, end));
        tr.setMeta(spellKey, {
          lastAutoCorrect: {
            from: start,
            to: end,
            original: word,
            replacement: res.replacement,
            separator: text,
            wordKey: res.wordKey,
          },
        });
        view.dispatch(tr);
        return true;
      },
      // shortcut: se recalcula en cada transacción (lookups en caché); si una página enorme lo siente, memoizar por doc.
      decorations: (state) => DecorationSet.create(
        state.doc,
        visibleErrors(state).map((e) => Decoration.inline(e.from, e.to, { class: classForSpellKind(e.kind) })),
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
      },
    },
  });
}
