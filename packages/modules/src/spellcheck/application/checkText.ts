import type { Language } from "../domain/languages";
import { checkableWords } from "../domain/skip";
import { isMisspelled } from "../domain/misspelled";
import type { SpellEngine } from "../ports/spellEngine";
import type { PersonalDictionary } from "./personalDictionary";

export interface Misspelling { text: string; start: number; end: number }
export interface CheckDeps { engine: SpellEngine; personal: PersonalDictionary; langs: readonly Language[]; pageId: string }

const MAX_SUGGESTIONS = 5;

export async function checkText(text: string, { engine, personal, langs, pageId }: CheckDeps): Promise<Misspelling[]> {
  const candidates = checkableWords(text).filter((t) => !personal.isIgnored(t.text, pageId));
  const unique = [...new Set(candidates.map((t) => t.text))];
  const known = new Map<Language, Map<string, boolean>>();
  for (const l of langs) {
    const res = await engine.check(l, unique);
    known.set(l, new Map(unique.map((w, i) => [w, res[i] ?? true])));
  }
  return candidates.filter((t) => isMisspelled(t.text, langs, (l, w) => known.get(l)?.get(w) ?? true));
}

// Las sugerencias son caras: se piden solo cuando el usuario abre el menú de la palabra.
export async function suggestFor(word: string, langs: readonly Language[], engine: SpellEngine): Promise<string[]> {
  const lists = await Promise.all(langs.map((l) => engine.suggest(l, word)));
  return [...new Set(lists.flat())].slice(0, MAX_SUGGESTIONS);
}
