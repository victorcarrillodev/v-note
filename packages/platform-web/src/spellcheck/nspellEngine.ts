import nspell from "nspell";
import type { Language, SpellEngine } from "@vnote/modules/spellcheck";
import type { DictionaryLoader } from "./dictionaryLoader";

type Speller = ReturnType<typeof nspell>;

export function createNspellEngine(loadDictionary: DictionaryLoader): SpellEngine {
  const spellers = new Map<Language, Promise<Speller>>();
  // Se guarda la promesa, no el resultado: dos `load` simultáneos comparten una sola carga.
  const get = (lang: Language) => {
    let p = spellers.get(lang);
    if (!p) { p = loadDictionary(lang).then((d) => nspell({ aff: d.aff, dic: d.dic })); spellers.set(lang, p); }
    return p;
  };
  return {
    async load(lang) { await get(lang); },
    async check(lang, words) {
      if (!spellers.has(lang)) return words.map(() => true);
      const s = await get(lang);
      return words.map((w) => s.correct(w));
    },
    async suggest(lang, word) {
      if (!spellers.has(lang)) return [];
      return (await get(lang)).suggest(word);
    },
  };
}
