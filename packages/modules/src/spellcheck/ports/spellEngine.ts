import type { Language } from "../domain/languages";

// Motor ortográfico asíncrono (puede vivir en un worker). `check` va por lotes: un booleano por palabra.
// Un idioma sin cargar es «sin opinión»: `check` devuelve todo true y `suggest` [].
export interface SpellEngine {
  load(lang: Language): Promise<void>;
  check(lang: Language, words: readonly string[]): Promise<boolean[]>;
  suggest(lang: Language, word: string): Promise<string[]>;
}
