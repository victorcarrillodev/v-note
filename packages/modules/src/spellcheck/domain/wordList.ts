// Formato .txt del diccionario personal: una palabra por línea (`palabra` o `palabra\tetiqueta`); `#` comenta.
export const WORD_LANG_TAGS = ["es", "en", "tech"] as const;
export type WordLangTag = (typeof WORD_LANG_TAGS)[number];

export interface WordEntry {
  word: string;
  tag?: WordLangTag;
}

export const normalizeWord = (w: string): string => w.normalize("NFC").trim().toLowerCase();

export function parseWordEntry(line: string): WordEntry | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  const [rawWord = "", rawTag = ""] = trimmed.split("\t");
  const word = normalizeWord(rawWord);
  if (!word) return null;
  const candidateTag = rawTag.trim().toLowerCase();
  const tag = (WORD_LANG_TAGS as readonly string[]).includes(candidateTag)
    ? (candidateTag as WordLangTag)
    : undefined;
  return tag ? { word, tag } : { word };
}

export function formatWordEntry(word: string, tag?: WordLangTag): string {
  const norm = normalizeWord(word);
  return tag ? `${norm}\t${tag}` : norm;
}

export type WordMap = Map<string, WordLangTag | undefined>;

/** Líneas → palabras únicas; si una se repite, gana la que lleva etiqueta. */
export function wordMap(lines: readonly string[]): WordMap {
  const map: WordMap = new Map();
  for (const line of lines) {
    const entry = parseWordEntry(line);
    if (!entry) continue;
    if (!map.has(entry.word) || (!map.get(entry.word) && entry.tag)) {
      map.set(entry.word, entry.tag);
    }
  }
  return map;
}

/** Entradas ordenadas, opcionalmente filtradas por texto. */
export function wordEntries(map: WordMap, query = ""): WordEntry[] {
  const q = normalizeWord(query);
  return [...map.entries()]
    .filter(([w]) => w.includes(q))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([word, tag]) => (tag ? { word, tag } : { word }));
}

const wordLines = (map: WordMap): string[] => wordEntries(map).map((e) => formatWordEntry(e.word, e.tag));

export function parseWordList(text: string): string[] {
  return wordLines(wordMap(text.split(/\r?\n/)));
}

export function serializeWordList(words: readonly string[]): string {
  const list = wordLines(wordMap(words));
  return list.length ? `${list.join("\n")}\n` : "";
}

/**
 * Lista que llega de una sincronización más lo que la persona cambió mientras corría: `base` es lo que había
 * cuando se tomó la copia y `current` lo que hay ahora. Así no se pierde una palabra agregada en medio.
 */
export function rebaseWords(incoming: readonly string[], base: readonly string[], current: readonly string[]): string[] {
  const next = wordMap(incoming), was = wordMap(base), now = wordMap(current);
  for (const word of was.keys()) if (!now.has(word)) next.delete(word);
  for (const [word, tag] of now) if (!was.has(word) || was.get(word) !== tag) next.set(word, tag);
  return wordLines(next);
}
