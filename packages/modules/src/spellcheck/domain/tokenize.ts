export interface Token { text: string; start: number; end: number }

// Letras (con sus tildes sueltas, texto NFD), dígitos y _ forman palabra; un apóstrofe interno no la corta (don't). El guion sí.
const WORD = /[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}\p{N}_]+)*/gu;

export function tokenize(text: string): Token[] {
  return Array.from(text.matchAll(WORD), (m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }));
}
