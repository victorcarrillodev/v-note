// S9: fragmentos que no se revisan (URLs, emails, @menciones, código inline, identificadores, siglas).
import { tokenize, type Token } from "./tokenize";

const PROTECTED = [
  /`[^`]*`/g,
  /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /@[\w.-]+/g,
];

export function protectedSpans(text: string): Array<[number, number]> {
  return PROTECTED.flatMap((re) => Array.from(text.matchAll(re), (m): [number, number] => [m.index, m.index + m[0].length]));
}

export function shouldSkip(word: string): boolean {
  return word.length < 2
    || /[\p{N}_]/u.test(word)        // dígitos o snake_case
    || /\p{Ll}\p{Lu}/u.test(word)    // camelCase / CamelCase / iPhone
    || /^\p{Lu}{2,5}$/u.test(word);  // siglas cortas (shortcut: >5 mayúsculas se revisan, ajustar si molesta)
}

export function checkableWords(text: string): Token[] {
  const spans = protectedSpans(text);
  return tokenize(text).filter((t) => !shouldSkip(t.text) && !spans.some(([s, e]) => t.start >= s && t.start < e));
}
