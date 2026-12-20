import type { Language } from "../domain/languages";
import { createAutoCorrectLearning } from "../domain/autoCorrectLearning";
import { normalizeWord } from "../domain/wordList";
import { effectiveSpellConfig, isSpanishLang, type SpellSettings } from "../domain/spellSettings";
import type { SpellEngine } from "../ports/spellEngine";
import type { GrammarEngine } from "../ports/grammarEngine";
import { analyzeText, checkText, suggestFor, type Misspelling } from "./checkText";
import type { PersonalDictionary } from "./personalDictionary";
import type { AutoCorrectSkipStore } from "./spellPrefs";

export type BlockSpellMode = "off" | "es" | "en";

export interface SpellServices {
  engine: SpellEngine;
  personal: PersonalDictionary;
  settings: () => SpellSettings;
  autoCorrectSkip?: AutoCorrectSkipStore;
  grammarEngine?: GrammarEngine;
}

export interface PageSpellInfo {
  pageId: string;
  override?: readonly string[] | undefined;
  spanishOnly?: boolean | undefined;
  noCloud?: boolean | undefined;
  ignoredWords?: readonly string[] | undefined;
  blockOverrides?: Readonly<Record<string, BlockSpellMode>> | undefined;
  onIgnoreInPage?: ((word: string) => void) | undefined;
}

const bareWord = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Lo que un editor necesita del corrector para una página: revisar, sugerir y las acciones del menú. */
export function createSpellSession(services: SpellServices, page: () => PageSpellInfo) {
  const { engine, personal } = services;
  const fallbackSkip = createAutoCorrectLearning();
  const loaded = new Set<Language>();
  const config = () => {
    const info = page();
    return effectiveSpellConfig(services.settings(), info.override, {
      spanishOnly: info.spanishOnly,
      noCloud: info.noCloud,
    });
  };
  const langs = () => config().langs;
  const ready = async (ls: readonly Language[]) => {
    for (const l of ls) if (!loaded.has(l)) { await engine.load(l); loaded.add(l); }
  };
  const extraIgnoredSet = (): ReadonlySet<string> | undefined => {
    const list = page().ignoredWords;
    if (!list || list.length === 0) return undefined;
    return new Set(list.map(normalizeWord).filter(Boolean));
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
    /** Marca «Es inglés»: global con etiqueta EN, salvo si choca con español sin tilde (solo esa aparición). */
    markAsEnglish: (word: string, suggestions: readonly string[] = [], offset?: number): void | Promise<void> => {
      const collides = suggestions.some((s) => s !== word && bareWord(s) === bareWord(word));
      if (!collides) return personal.add(word, "en");
      if (offset !== undefined) personal.ignoreOccurrence(page().pageId, word, offset);
      else personal.ignoreInSession(word);
    },
    async check(text: string, opts?: { allowBlockStart?: boolean; forceLang?: "es" | "en" }): Promise<Misspelling[]> {
      const cfg = config();
      await ready([...new Set([...cfg.langs, ...cfg.englishLangs])]);
      const extraIgnored = extraIgnoredSet();
      return checkText(text, {
        engine,
        personal,
        langs: cfg.langs,
        ...(cfg.primaryLang ? { primaryLang: cfg.primaryLang } : {}),
        englishLangs: cfg.englishLangs,
        allowEnglish: cfg.allowEnglish,
        allowCloud: cfg.allowCloud,
        ...(opts?.allowBlockStart !== undefined ? { allowBlockStart: opts.allowBlockStart } : {}),
        ...(opts?.forceLang ? { forceLang: opts.forceLang } : {}),
        ...(extraIgnored ? { extraIgnored } : {}),
        ...(services.grammarEngine ? { grammarEngine: services.grammarEngine } : {}),
        pageId: page().pageId,
      });
    },
    async analyze(text: string, opts?: { allowBlockStart?: boolean; forceLang?: "es" | "en" }): Promise<Misspelling[]> {
      const cfg = config();
      await ready([...new Set([...cfg.langs, ...cfg.englishLangs])]);
      const extraIgnored = extraIgnoredSet();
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
        ...(extraIgnored ? { extraIgnored } : {}),
        ...(services.grammarEngine ? { grammarEngine: services.grammarEngine } : {}),
        pageId: page().pageId,
      });
    },
    async suggest(word: string): Promise<string[]> {
      const cfg = config();
      await ready(cfg.langs);
      return suggestFor(word, cfg.langs, engine);
    },
    add: (word: string) => personal.add(word),
    ignoreOnce: (word: string) => personal.ignoreInSession(word),
    ignoreInPage: (word: string) => {
      const norm = normalizeWord(word);
      personal.ignoreInPage(page().pageId, norm);
      if (norm) page().onIgnoreInPage?.(norm);
    },
  };
}
export type SpellSession = ReturnType<typeof createSpellSession>;

/** Evento de ventana que pide abrir el panel de revisión ortográfica de la página abierta. */
export const SPELL_REVIEW_EVENT = "vnote:spell-review";

/** Evento de ventana que pide abrir la revisión de todas las páginas del espacio. */
export const SPELL_WORKSPACE_EVENT = "vnote:spell-workspace";
