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

function mergeEntries(lines: readonly string[]): WordEntry[] {
  const map = new Map<string, WordLangTag | undefined>();
  for (const line of lines) {
    const entry = parseWordEntry(line);
    if (!entry) continue;
    if (!map.has(entry.word) || (!map.get(entry.word) && entry.tag)) {
      map.set(entry.word, entry.tag);
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([word, tag]) => (tag ? { word, tag } : { word }));
}

export function parseWordList(text: string): string[] {
  return mergeEntries(text.split(/\r?\n/)).map((e) => formatWordEntry(e.word, e.tag));
}

export function serializeWordList(words: readonly string[]): string {
  const list = mergeEntries(words).map((e) => formatWordEntry(e.word, e.tag));
  return list.length ? `${list.join("\n")}\n` : "";
}
