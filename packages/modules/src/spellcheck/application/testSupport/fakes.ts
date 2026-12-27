import type { Language } from "../../domain/languages";
import type { SpellEngine } from "../../ports/spellEngine";
import type { PersonalDictionaryStore } from "../../ports/personalDictionaryStore";

export class MemoryPersonalStore implements PersonalDictionaryStore {
  words: string[] = [];
  writes = 0;
  async read() { return this.writes || this.words.length ? [...this.words] : null; }
  async write(words: string[]) { this.words = [...words]; this.writes++; }
}

// Motor falso: diccionarios como listas de palabras en minúsculas; `suggestions` fijas por «idioma:palabra».
export class FakeEngine implements SpellEngine {
  loaded = new Set<Language>();
  constructor(private dicts: Partial<Record<Language, string[]>>, private suggestions: Record<string, string[]> = {}) {}
  async load(lang: Language) { this.loaded.add(lang); }
  async check(lang: Language, words: readonly string[]) {
    return words.map((w) => !this.loaded.has(lang) || (this.dicts[lang] ?? []).includes(w.toLowerCase()));
  }
  async suggest(lang: Language, word: string) { return this.loaded.has(lang) ? (this.suggestions[`${lang}:${word}`] ?? []) : []; }
}
