import type { PersonalDictionaryStore } from "../ports/personalDictionaryStore";
import { formatWordEntry, normalizeWord, parseWordEntry, parseWordList, serializeWordList, type WordEntry, type WordLangTag } from "../domain/wordList";

export class PersonalDictionary {
  private words = new Map<string, WordLangTag | undefined>();
  private session = new Set<string>();
  private occurrences = new Set<string>();
  private pages = new Map<string, Set<string>>();

  constructor(private store: PersonalDictionaryStore) {}

  async load(): Promise<void> {
    this.words = new Map();
    for (const line of await this.store.read()) {
      const entry = parseWordEntry(line);
      if (!entry) continue;
      if (!this.words.has(entry.word) || (!this.words.get(entry.word) && entry.tag)) {
        this.words.set(entry.word, entry.tag);
      }
    }
  }

  has(word: string): boolean { return this.words.has(normalizeWord(word)); }

  tagOf(word: string): WordLangTag | undefined { return this.words.get(normalizeWord(word)); }

  list(query = ""): string[] {
    const q = normalizeWord(query);
    return [...this.words.keys()].filter((w) => w.includes(q)).sort();
  }

  entries(query = ""): WordEntry[] {
    const q = normalizeWord(query);
    return [...this.words.entries()]
      .filter(([w]) => w.includes(q))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([word, tag]) => (tag ? { word, tag } : { word }));
  }

  exportEntries(): string[] {
    return this.entries().map((e) => formatWordEntry(e.word, e.tag));
  }

  async add(word: string, tag?: WordLangTag): Promise<void> {
    const entry = parseWordEntry(tag ? `${word}\t${tag}` : word);
    if (!entry) return;
    if (this.words.has(entry.word) && (entry.tag === undefined || this.words.get(entry.word) === entry.tag)) return;
    this.words.set(entry.word, entry.tag ?? this.words.get(entry.word));
    await this.save();
  }

  async setTag(word: string, tag?: WordLangTag): Promise<void> {
    const w = normalizeWord(word);
    if (!this.words.has(w) || this.words.get(w) === tag) return;
    this.words.set(w, tag);
    await this.save();
  }

  async remove(word: string): Promise<void> {
    if (this.words.delete(normalizeWord(word))) await this.save();
  }

  ignoreInSession(word: string): void { this.session.add(normalizeWord(word)); }

  ignoreOccurrence(pageId: string, word: string, offset: number): void {
    this.occurrences.add(`${pageId}\0${offset}\0${normalizeWord(word)}`);
  }

  ignoreInPage(pageId: string, word: string): void {
    const set = this.pages.get(pageId) ?? new Set<string>();
    set.add(normalizeWord(word));
    this.pages.set(pageId, set);
  }

  isIgnored(word: string, pageId: string, opts?: { allowEnglish?: boolean }): boolean {
    const w = normalizeWord(word);
    if (this.session.has(w) || (this.pages.get(pageId)?.has(w) ?? false)) return true;
    if (!this.words.has(w)) return false;
    if (opts?.allowEnglish === false && this.words.get(w) === "en") return false;
    return true;
  }

  isOccurrenceIgnored(word: string, pageId: string, offset?: number, opts?: { allowEnglish?: boolean }): boolean {
    if (this.isIgnored(word, pageId, opts)) return true;
    return offset !== undefined && this.occurrences.has(`${pageId}\0${offset}\0${normalizeWord(word)}`);
  }

  async importText(text: string): Promise<void> {
    let changed = false;
    for (const line of parseWordList(text)) {
      const entry = parseWordEntry(line);
      if (!entry) continue;
      if (!this.words.has(entry.word) || (!this.words.get(entry.word) && entry.tag)) {
        this.words.set(entry.word, entry.tag ?? this.words.get(entry.word));
        changed = true;
      }
    }
    if (changed) await this.save();
  }

  /** Deja exactamente esta lista (p. ej. la que llegó ya fusionada del respaldo). */
  async replaceAll(words: readonly string[]): Promise<void> {
    const next = new Map<string, WordLangTag | undefined>();
    for (const line of words) {
      const entry = parseWordEntry(line);
      if (!entry) continue;
      if (!next.has(entry.word) || (!next.get(entry.word) && entry.tag)) {
        next.set(entry.word, entry.tag);
      }
    }
    const same = next.size === this.words.size && [...next.entries()].every(([w, t]) => this.words.has(w) && this.words.get(w) === t);
    if (same) return;
    this.words = next;
    await this.save();
  }

  exportText(): string { return serializeWordList(this.exportEntries()); }

  private save(): Promise<void> { return this.store.write(this.exportEntries()); }
}
