import type { Language } from "./languages";

export type SpellKind =
  | "spelling"
  | "doubt"
  | "english"
  | "question"
  | "joined"
  | "repeated"
  | "spacing"
  | "capital"
  | "grammar";

export interface Misspelling {
  text: string;
  start: number;
  end: number;
  kind?: SpellKind;
  suggestions?: string[];
  isError?: boolean;
}

// Con varios idiomas activos, la palabra es válida si cualquiera la conoce (S2).
export function isMisspelled(
  word: string,
  langs: readonly Language[],
  check: (lang: Language, word: string) => boolean,
): boolean {
  return langs.length > 0 && !langs.some((l) => check(l, word));
}
