import type { ScopedDictionary } from "../domain/dictionaryScope";
import { formatWordEntry, normalizeWord, wordEntries, wordMap, type WordMap } from "../domain/wordList";

export interface WordListSource {
  /** Lista vigente, en el formato de siempre (`palabra` o `palabra\tetiqueta`). */
  read(): readonly string[];
  /** Cambia la lista partiendo de la guardada en ese momento, para que dos cambios seguidos no se pisen. */
  update(change: (words: readonly string[]) => string[]): Promise<void>;
  subscribe(listener: () => void): () => void;
}

/** Diccionario sobre una lista que guarda otro (alcance Página: el estilo de la página). No tiene copia propia. */
export function createListDictionary({ read, update, subscribe }: WordListSource): ScopedDictionary {
  const edit = (change: (map: WordMap) => void) => update((words) => {
    const map = wordMap(words);
    change(map);
    return wordEntries(map).map((e) => formatWordEntry(e.word, e.tag));
  });
  return {
    entries: (query) => wordEntries(wordMap(read()), query),
    add: async (word, tag) => {
      const w = normalizeWord(word);
      if (w) await edit((map) => { const had = map.get(w); map.set(w, tag ?? (had === "en" ? undefined : had)); });
    },
    remove: (word) => edit((map) => { map.delete(normalizeWord(word)); }),
    setTag: (word, tag) => edit((map) => { const w = normalizeWord(word); if (map.has(w)) map.set(w, tag); }),
    subscribe,
  };
}
