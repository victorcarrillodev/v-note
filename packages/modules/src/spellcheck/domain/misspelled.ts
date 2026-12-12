import type { Language } from "./languages";

// Con varios idiomas activos, la palabra es válida si cualquiera la conoce (S2).
export function isMisspelled(word: string, langs: readonly Language[], check: (lang: Language, word: string) => boolean): boolean {
  return langs.length > 0 && !langs.some((l) => check(l, word));
}
