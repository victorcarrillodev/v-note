import { parseWordList, serializeWordList, type PersonalDictionaryStore } from "@vnote/modules/spellcheck";
import type { WebStorageLike } from "../backup/webSyncStateStore";

const defaultStorage = (): WebStorageLike | null => {
  try { return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null; } catch { return null; }
};

/** Lista personal en `localStorage` (formato .txt); en memoria si el navegador lo bloquea o se llena. */
export class WebPersonalDictionaryStore implements PersonalDictionaryStore {
  private fallback: string[] | null = null;
  private readonly storage: WebStorageLike | null;

  constructor(storage?: WebStorageLike | null, private readonly key = "vnote:personal_dictionary") {
    this.storage = storage === undefined ? defaultStorage() : storage;
  }

  async read(): Promise<string[] | null> {
    try {
      const raw = this.storage?.getItem(this.key);
      if (raw != null) return parseWordList(raw);
    } catch { /* bloqueado: se usa la copia en memoria */ }
    return this.fallback && [...this.fallback];
  }

  async write(words: string[]): Promise<void> {
    const text = serializeWordList(words);
    this.fallback = parseWordList(text);
    try { this.storage?.setItem(this.key, text); } catch { /* cuota llena o modo privado */ }
  }
}
