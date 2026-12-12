// Formato .txt del diccionario personal: una palabra por línea; `#` comenta.
export const normalizeWord = (w: string): string => w.normalize("NFC").trim().toLowerCase();

// Orden por unidad de código (no por locale) para que la salida sea idéntica en cualquier equipo.
const uniqueSorted = (words: Iterable<string>): string[] => [...new Set(words)].sort();

export function parseWordList(text: string): string[] {
  const words = text.split(/\r?\n/).filter((l) => !l.trim().startsWith("#")).map(normalizeWord).filter(Boolean);
  return uniqueSorted(words);
}

export function serializeWordList(words: readonly string[]): string {
  const list = uniqueSorted(words.map(normalizeWord).filter(Boolean));
  return list.length ? `${list.join("\n")}\n` : "";
}
