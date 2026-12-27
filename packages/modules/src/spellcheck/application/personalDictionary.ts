import type { PersonalDictionaryStore } from "../ports/personalDictionaryStore";
import type { ScopedDictionary } from "../domain/dictionaryScope";
import { formatWordEntry, normalizeWord, parseWordEntry, parseWordList, rebaseWords, serializeWordList, wordEntries, wordMap, type WordEntry, type WordLangTag, type WordMap } from "../domain/wordList";

/** Lista de palabras con su almacén (alcance Global y alcance Espacio). También lleva lo ignorado en memoria. */
export class PersonalDictionary implements ScopedDictionary {
  private words: WordMap = new Map();
  /** Se escribió alguna vez: vacío y sin usar no son lo mismo al sincronizar. */
  private used = false;
  private session = new Set<string>();
  private occurrences = new Set<string>();
  private pages = new Map<string, Set<string>>();
  private listeners = new Set<() => void>();
  private changes = 0;
  private saving: Promise<void> = Promise.resolve();

  constructor(private store: PersonalDictionaryStore) {}

  async load(): Promise<void> {
    let seen: number, lines: string[] | null;
    // Una palabra agregada mientras se leía manda sobre lo leído: se vuelve a leer, ya con ella guardada.
    do {
      seen = this.changes;
      await this.saving.catch(() => {});
      lines = await this.store.read();
    } while (seen !== this.changes);
    this.used = lines !== null;
    if (this.replace(wordMap(lines ?? []))) this.notify();
  }

  /** Cambia la lista entera; falso si ya era esa. */
  private replace(next: WordMap): boolean {
    const same = next.size === this.words.size && [...next.entries()].every(([w, t]) => this.words.has(w) && this.words.get(w) === t);
    if (!same) this.words = next;
    return !same;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  has(word: string): boolean { return this.words.has(normalizeWord(word)); }

  tagOf(word: string): WordLangTag | undefined { return this.words.get(normalizeWord(word)); }

  list(query = ""): string[] { return this.entries(query).map((e) => e.word); }

  entries(query = ""): WordEntry[] { return wordEntries(this.words, query); }

  exportEntries(): string[] {
    return this.entries().map((e) => formatWordEntry(e.word, e.tag));
  }

  /** Lo que va al respaldo: `null` si nunca se usó (sin archivo), lista vacía si se quitaron todas. */
  backupEntries(): string[] | null { return this.used ? this.exportEntries() : null; }

  async add(word: string, tag?: WordLangTag): Promise<void> {
    const entry = parseWordEntry(tag ? `${word}\t${tag}` : word);
    if (!entry) return;
    const known = this.words.has(entry.word), had = this.words.get(entry.word);
    // Agregarla sin idioma la acepta en cualquiera: quita la marca «en», pero no las demás.
    const next = entry.tag ?? (had === "en" ? undefined : had);
    if (known && had === next) return;
    this.words.set(entry.word, next);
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

  ignoreInSession(word: string): void { this.session.add(normalizeWord(word)); this.notify(); }

  // shortcut: la aparición se reconoce por página, palabra y lugar en su bloque; dos bloques con el mismo texto comparten la marca. Usar el id del bloque si molesta.
  ignoreOccurrence(pageId: string, word: string, offset: number): void {
    this.occurrences.add(`${pageId}\0${offset}\0${normalizeWord(word)}`);
    this.notify();
  }

  ignoreInPage(pageId: string, word: string): void {
    const set = this.pages.get(pageId) ?? new Set<string>();
    set.add(normalizeWord(word));
    this.pages.set(pageId, set);
    this.notify();
  }

  unignoreInPage(pageId: string, word: string): void {
    if (this.pages.get(pageId)?.delete(normalizeWord(word))) this.notify();
  }

  isIgnored(word: string, pageId: string): boolean {
    const w = normalizeWord(word);
    return this.words.has(w) || this.session.has(w) || (this.pages.get(pageId)?.has(w) ?? false);
  }

  isOccurrenceIgnored(word: string, pageId: string, offset?: number): boolean {
    if (this.isIgnored(word, pageId)) return true;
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

  /**
   * Deja exactamente esta lista (p. ej. la que llegó ya fusionada del respaldo). Con `base` (lo que había al
   * empezar la sincronización) conserva además lo que se agregó o quitó mientras corría.
   */
  async replaceAll(words: readonly string[], base?: readonly string[]): Promise<void> {
    const changed = this.replace(wordMap(base ? rebaseWords(words, base, this.exportEntries()) : words));
    if (changed || !this.used) await this.save();
  }

  exportText(): string { return serializeWordList(this.exportEntries()); }

  private notify(): void { for (const l of [...this.listeners]) l(); }

  /** Guarda la lista entera; las escrituras van una tras otra para que la última gane. */
  private save(): Promise<void> {
    this.changes++;
    this.used = true;
    const lines = this.exportEntries();
    this.saving = this.saving.catch(() => {}).then(() => this.store.write(lines));
    this.notify();
    return this.saving;
  }
}
