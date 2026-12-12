import type { PersonalDictionaryStore } from "../ports/personalDictionaryStore";
import { normalizeWord, parseWordList, serializeWordList } from "../domain/wordList";

export class PersonalDictionary {
  private words = new Set<string>();
  private session = new Set<string>();
  // shortcut: «ignorar en la página» vive solo en memoria (se pierde al cerrar), persistir si se pide.
  private pages = new Map<string, Set<string>>();

  constructor(private store: PersonalDictionaryStore) {}

  async load(): Promise<void> { this.words = new Set((await this.store.read()).map(normalizeWord).filter(Boolean)); }

  has(word: string): boolean { return this.words.has(normalizeWord(word)); }

  list(query = ""): string[] {
    const q = normalizeWord(query);
    return [...this.words].filter((w) => w.includes(q)).sort();
  }

  async add(word: string): Promise<void> {
    const w = normalizeWord(word);
    if (!w || this.words.has(w)) return;
    this.words.add(w);
    await this.save();
  }

  async remove(word: string): Promise<void> {
    if (this.words.delete(normalizeWord(word))) await this.save();
  }

  ignoreInSession(word: string): void { this.session.add(normalizeWord(word)); }

  ignoreInPage(pageId: string, word: string): void {
    const set = this.pages.get(pageId) ?? new Set<string>();
    set.add(normalizeWord(word));
    this.pages.set(pageId, set);
  }

  isIgnored(word: string, pageId: string): boolean {
    const w = normalizeWord(word);
    return this.words.has(w) || this.session.has(w) || (this.pages.get(pageId)?.has(w) ?? false);
  }

  async importText(text: string): Promise<void> {
    const before = this.words.size;
    for (const w of parseWordList(text)) this.words.add(w);
    if (this.words.size !== before) await this.save();
  }

  /** Deja exactamente esta lista (p. ej. la que llegó ya fusionada del respaldo). */
  async replaceAll(words: readonly string[]): Promise<void> {
    const next = new Set(words.map(normalizeWord).filter(Boolean));
    if (next.size === this.words.size && [...next].every((w) => this.words.has(w))) return;
    this.words = next;
    await this.save();
  }

  exportText(): string { return serializeWordList([...this.words]); }

  private save(): Promise<void> { return this.store.write(this.list()); }
}
