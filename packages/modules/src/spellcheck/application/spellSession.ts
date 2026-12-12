import type { Language } from "../domain/languages";
import { effectiveLangs, type SpellSettings } from "../domain/spellSettings";
import type { SpellEngine } from "../ports/spellEngine";
import { checkText, suggestFor, type Misspelling } from "./checkText";
import type { PersonalDictionary } from "./personalDictionary";

export interface SpellServices { engine: SpellEngine; personal: PersonalDictionary; settings: () => SpellSettings }
export interface PageSpellInfo { pageId: string; override?: readonly string[] | undefined }

/** Lo que un editor necesita del corrector para una página: revisar, sugerir y las acciones del menú. */
export function createSpellSession(services: SpellServices, page: () => PageSpellInfo) {
  const { engine, personal } = services;
  const loaded = new Set<Language>();
  const langs = () => effectiveLangs(services.settings(), page().override);
  const ready = async (ls: readonly Language[]) => {
    for (const l of ls) if (!loaded.has(l)) { await engine.load(l); loaded.add(l); }
  };
  return {
    langs,
    async check(text: string): Promise<Misspelling[]> {
      const ls = langs();
      await ready(ls);
      return checkText(text, { engine, personal, langs: ls, pageId: page().pageId });
    },
    async suggest(word: string): Promise<string[]> {
      const ls = langs();
      await ready(ls);
      return suggestFor(word, ls, engine);
    },
    add: (word: string) => personal.add(word),
    ignoreOnce: (word: string) => personal.ignoreInSession(word),
    ignoreInPage: (word: string) => personal.ignoreInPage(page().pageId, word),
  };
}
export type SpellSession = ReturnType<typeof createSpellSession>;

/** Evento de ventana que pide abrir el panel de revisión ortográfica de la página abierta. */
export const SPELL_REVIEW_EVENT = "vnote:spell-review";
