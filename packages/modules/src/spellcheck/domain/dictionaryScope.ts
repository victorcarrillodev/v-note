import type { WordEntry, WordLangTag } from "./wordList";

/** Dónde vale una palabra agregada. Es válida si está en cualquiera de los alcances (spec 018, RF-16). */
export type DictionaryScope = "page" | "workspace" | "global";

/** Palabras de un solo alcance. Los tres se usan igual desde el corrector y desde Ajustes. */
export interface ScopedDictionary {
  entries(query?: string): WordEntry[];
  add(word: string, tag?: WordLangTag): Promise<void>;
  remove(word: string): Promise<void>;
  setTag(word: string, tag?: WordLangTag): Promise<void>;
  /** Avisa de cada cambio, venga de donde venga. Devuelve cómo dejar de escuchar. */
  subscribe(listener: () => void): () => void;
}
