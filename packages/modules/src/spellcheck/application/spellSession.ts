import type { Language } from "../domain/languages";
import { effectiveSpellConfig, isSpanishLang, type SpellSettings } from "../domain/spellSettings";
import type { SpellEngine } from "../ports/spellEngine";
import { analyzeText, checkText, suggestFor, type Misspelling } from "./checkText";
import type { PersonalDictionary } from "./personalDictionary";

export interface SpellServices { engine: SpellEngine; personal: PersonalDictionary; settings: () => SpellSettings }
export interface PageSpellInfo { pageId: string; override?: readonly string[] | undefined }

/** Lo que un editor necesita del corrector para una página: revisar, sugerir y las acciones del menú. */
export function createSpellSession(services: SpellServices, page: () => PageSpellInfo) {
  const { engine, personal } = services;
  const loaded = new Set<Language>();
  const config = () => effectiveSpellConfig(services.settings(), page().override);
  const langs = () => config().langs;
  const ready = async (ls: readonly Language[]) => {
    for (const l of ls) if (!loaded.has(l)) { await engine.load(l); loaded.add(l); }
  };
  return {
    langs,
    /** ¿Se autocorrige al escribir? Solo con el corrector activo y español como idioma principal. */
    autoCorrect: () => {
      const cfg = config();
      return services.settings().autoCorrect === true && cfg.primaryLang !== null && isSpanishLang(cfg.primaryLang);
    },
    async check(text: string): Promise<Misspelling[]> {
      const cfg = config();
      await ready([...new Set([...cfg.langs, ...cfg.englishLangs])]);
      return checkText(text, {
        engine,
        personal,
        langs: cfg.langs,
        ...(cfg.primaryLang ? { primaryLang: cfg.primaryLang } : {}),
        englishLangs: cfg.englishLangs,
        allowEnglish: cfg.allowEnglish,
        pageId: page().pageId,
      });
    },
    async analyze(text: string): Promise<Misspelling[]> {
      const cfg = config();
      await ready([...new Set([...cfg.langs, ...cfg.englishLangs])]);
      return analyzeText(text, {
        engine,
        personal,
        langs: cfg.langs,
        ...(cfg.primaryLang ? { primaryLang: cfg.primaryLang } : {}),
        englishLangs: cfg.englishLangs,
        allowEnglish: cfg.allowEnglish,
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
    ignoreInPage: (word: string) => personal.ignoreInPage(page().pageId, word),
  };
}
export type SpellSession = ReturnType<typeof createSpellSession>;

/** Evento de ventana que pide abrir el panel de revisión ortográfica de la página abierta. */
export const SPELL_REVIEW_EVENT = "vnote:spell-review";

/** Evento de ventana que pide abrir la revisión de todas las páginas del espacio. */
export const SPELL_WORKSPACE_EVENT = "vnote:spell-workspace";
