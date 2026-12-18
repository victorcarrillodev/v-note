import type { Language } from "../domain/languages";
import type { SpellEngine } from "../ports/spellEngine";

const MIN_LEN = 4;
const ONE_LETTER = /^[aeouy]$/i; // únicas palabras de una letra válidas al despegar
const MAX_JOINS = 3;

/** Todas las formas de partir la palabra en dos (partes de 2+ letras, o de 1 si es a/e/o/u/y). */
export function splitPairs(word: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (word.length < MIN_LEN || /['’]/.test(word)) return out;
  for (let i = 1; i < word.length; i++) {
    const a = word.slice(0, i), b = word.slice(i);
    if ((a.length > 1 || ONE_LETTER.test(a)) && (b.length > 1 || ONE_LETTER.test(b))) out.push([a, b]);
  }
  return out;
}

/** Palabras pegadas: devuelve «a b» para cada partición cuyas dos partes existen en el diccionario. */
export async function suggestSplits(word: string, langs: readonly Language[], engine: SpellEngine): Promise<string[]> {
  const pairs = splitPairs(word);
  if (pairs.length === 0) return [];
  const parts = [...new Set(pairs.flat())];
  const known = new Set<string>();
  for (const l of langs) (await engine.check(l, parts)).forEach((ok, i) => ok && known.add(parts[i]!));
  return pairs
    .filter(([a, b]) => known.has(a) && known.has(b))
    // Prefiere partes largas y parejas: «de casa» antes que «dec asa».
    .sort(([a1, b1], [a2, b2]) => Math.min(a2.length, b2.length) - Math.min(a1.length, b1.length))
    .slice(0, MAX_JOINS)
    .map(([a, b]) => `${a} ${b}`);
}
