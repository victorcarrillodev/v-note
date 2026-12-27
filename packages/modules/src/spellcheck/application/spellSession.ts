import type { Language } from "../domain/languages";
import { createAutoCorrectLearning } from "../domain/autoCorrectLearning";
import type { DictionaryScope, ScopedDictionary } from "../domain/dictionaryScope";
import type { SpellKind } from "../domain/misspelled";
import { normalizeWord, wordMap } from "../domain/wordList";
import { effectiveSpellConfig, isSpanishLang, type SpellSettings } from "../domain/spellSettings";
import type { SpellEngine } from "../ports/spellEngine";
import type { GrammarEngine } from "../ports/grammarEngine";
import { analyzeText, suggestFor, type Misspelling } from "./checkText";
import type { PersonalDictionary } from "./personalDictionary";
import type { AutoCorrectSkipStore } from "./spellPrefs";

export type BlockSpellMode = "off" | "es" | "en";

export interface SpellServices {
  engine: SpellEngine;
  /** Alcance Global, más lo ignorado en memoria. */
  personal: PersonalDictionary;
  /** Alcance del espacio abierto, si hay uno. */
  workspace?: ScopedDictionary | undefined;
  settings: () => SpellSettings;
  autoCorrectSkip?: AutoCorrectSkipStore;
  grammarEngine?: GrammarEngine;
}

export interface PageSpellInfo {
  pageId: string;
  override?: readonly string[] | undefined;
  spanishOnly?: boolean | undefined;
  noCloud?: boolean | undefined;
  /** Palabras del diccionario de la página (`style.spellIgnoredWords`). */
  ignoredWords?: readonly string[] | undefined;
  blockOverrides?: Readonly<Record<string, BlockSpellMode>> | undefined;
  /** Para agregar en el alcance Página; sin él ese alcance no se ofrece. */
  dictionary?: ScopedDictionary | undefined;
}

export interface AnalyzeOptions {
  allowBlockStart?: boolean;
  forceLang?: "es" | "en";
  /** Revisar como otra página (revisión de todo el espacio). */
  page?: PageSpellInfo;
}

/** Lo que un editor necesita del corrector para una página: revisar, sugerir y las acciones del menú. */
export function createSpellSession(services: SpellServices, page: () => PageSpellInfo) {
  const { engine, personal } = services;
  const fallbackSkip = createAutoCorrectLearning();
  const loaded = new Set<Language>();
  const configOf = (info: PageSpellInfo) => effectiveSpellConfig(services.settings(), info.override, {
    spanishOnly: info.spanishOnly,
    noCloud: info.noCloud,
  });
  const config = () => configOf(page());
  const langs = () => config().langs;
  const ready = async (ls: readonly Language[]) => {
    for (const l of ls) if (!loaded.has(l)) { await engine.load(l); loaded.add(l); }
  };
  /** Palabras de la página y del espacio; las globales las conoce `personal`. */
  const scopedWords = (info: PageSpellInfo): ReadonlySet<string> => new Set([
    ...wordMap(info.ignoredWords ?? []).keys(),
    ...(services.workspace?.entries() ?? []).map((e) => e.word),
  ]);
  const scoped = (scope: DictionaryScope): ScopedDictionary =>
    (scope === "page" ? page().dictionary : scope === "workspace" ? services.workspace : undefined) ?? personal;

  /** Agrega y devuelve cómo deshacerlo: la palabra queda como estaba en ese alcance. */
  const add = async (word: string, scope: DictionaryScope = "global", kind?: SpellKind): Promise<() => Promise<void>> => {
    const dictionary = scoped(scope), w = normalizeWord(word);
    const had = dictionary.entries(w).find((e) => e.word === w);
    await dictionary.add(word, kind === "english" ? "en" : undefined);
    return () => (had ? dictionary.setTag(w, had.tag) : dictionary.remove(w));
  };

  const analyze = async (text: string, opts?: AnalyzeOptions): Promise<Misspelling[]> => {
    const info = opts?.page ?? page();
    const cfg = configOf(info);
    await ready([...new Set([...cfg.langs, ...cfg.englishLangs])]);
    return analyzeText(text, {
      engine,
      personal,
      langs: cfg.langs,
      ...(cfg.primaryLang ? { primaryLang: cfg.primaryLang } : {}),
      englishLangs: cfg.englishLangs,
      allowEnglish: cfg.allowEnglish,
      allowCloud: cfg.allowCloud,
      ...(opts?.allowBlockStart !== undefined ? { allowBlockStart: opts.allowBlockStart } : {}),
      ...(opts?.forceLang ? { forceLang: opts.forceLang } : {}),
      extraIgnored: scopedWords(info),
      ...(services.grammarEngine ? { grammarEngine: services.grammarEngine } : {}),
      pageId: info.pageId,
    });
  };

  return {
    langs,
    primaryLang: () => config().primaryLang,
    isSpanishPrimary: () => {
      const p = config().primaryLang;
      return p !== null && isSpanishLang(p);
    },
    blockMode: (blockId: string): BlockSpellMode | undefined => page().blockOverrides?.[blockId],
    /** ¿Se autocorrige al escribir? Encendido por defecto con el corrector activo (ES y EN). */
    autoCorrect: () => {
      const cfg = config();
      return services.settings().autoCorrect !== false && cfg.primaryLang !== null;
    },
    isAutoCorrectSuppressed: (word: string) =>
      services.autoCorrectSkip ? services.autoCorrectSkip.isSuppressed(word) : fallbackSkip.isSuppressed(word),
    recordAutoCorrectRevert: (word: string) => {
      if (services.autoCorrectSkip) services.autoCorrectSkip.recordRevert(word);
      else fallbackSkip.recordRevert(word);
    },
    analyze,
    /** Solo los errores (sin el inglés permitido). */
    check: async (text: string, opts?: AnalyzeOptions) => (await analyze(text, opts)).filter((f) => f.isError !== false),
    async suggest(word: string): Promise<string[]> {
      const cfg = config();
      await ready(cfg.langs);
      return suggestFor(word, cfg.langs, engine);
    },
    /** Alcances donde se puede agregar ahora mismo. */
    scopes: (): DictionaryScope[] => [...(page().dictionary ? ["page" as const] : []), ...(services.workspace ? ["workspace" as const] : []), "global"],
    add,
    /** Solo esa aparición; sin lugar conocido, la palabra en toda la sesión. */
    ignoreOnce: (word: string, offset?: number) => {
      if (offset === undefined) personal.ignoreInSession(word);
      else personal.ignoreOccurrence(page().pageId, word, offset);
    },
    /** Todas en la página, solo hasta cerrar la app. Devuelve cómo deshacerlo. */
    ignoreInPage: (word: string): (() => void) => {
      const { pageId } = page();
      personal.ignoreInPage(pageId, word);
      return () => personal.unignoreInPage(pageId, word);
    },
    /** Avisa cuando cambia lo aceptado en cualquier alcance. El de la página llega con sus propiedades. */
    subscribe: (listener: () => void): (() => void) => {
      const stops = [personal.subscribe(listener), services.workspace?.subscribe(listener)];
      return () => { for (const stop of stops) stop?.(); };
    },
  };
}
export type SpellSession = ReturnType<typeof createSpellSession>;

/** Evento de ventana que pide abrir el panel de revisión ortográfica de la página abierta. */
export const SPELL_REVIEW_EVENT = "vnote:spell-review";

/** Evento de ventana que pide abrir la revisión de todas las páginas del espacio. */
export const SPELL_WORKSPACE_EVENT = "vnote:spell-workspace";
