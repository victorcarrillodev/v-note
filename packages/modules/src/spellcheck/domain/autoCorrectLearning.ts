// Aprendizaje de autocorrección: tras 2 reversiones con Retroceso, deja de autocorregir esa palabra.
import { normalizeWord } from "./wordList";

export const REVERT_SUPPRESS_THRESHOLD = 2;

const sortedUnique = (words: Iterable<string>): string[] =>
  [...new Set([...words].map(normalizeWord).filter(Boolean))].sort();

export function parseAutoCorrectSkip(raw: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return sortedUnique(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return [];
  }
}

export const serializeAutoCorrectSkip = (words: Iterable<string>): string => JSON.stringify(sortedUnique(words));

export interface AutoCorrectLearning {
  isSuppressed(word: string): boolean;
  recordRevert(word: string): { count: number; suppressedNow: boolean; list: string[] };
  list(): string[];
  replaceAll(words: Iterable<string>): void;
}

export function createAutoCorrectLearning(initial: Iterable<string> = []): AutoCorrectLearning {
  let suppressed = new Set(sortedUnique(initial));
  const counts = new Map<string, number>();

  return {
    isSuppressed: (word) => suppressed.has(normalizeWord(word)),
    recordRevert(word) {
      const key = normalizeWord(word);
      if (!key) return { count: 0, suppressedNow: false, list: [...suppressed].sort() };
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      const already = suppressed.has(key);
      const suppressedNow = !already && count >= REVERT_SUPPRESS_THRESHOLD;
      if (suppressedNow) suppressed.add(key);
      return { count, suppressedNow, list: [...suppressed].sort() };
    },
    list: () => [...suppressed].sort(),
    replaceAll(words) {
      suppressed = new Set(sortedUnique(words));
    },
  };
}
