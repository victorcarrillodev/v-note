import { parseWordList, serializeWordList, type PersonalDictionaryStore } from "@vnote/modules/spellcheck";
import { writeTauriFileAtomic, type TauriFsPort } from "../backup/tauriSyncStateStore";

const dec = new TextDecoder("utf-8", { fatal: true });

/** Lista personal en un archivo .txt local (escritura atómica temp + rename). */
export class TauriPersonalDictionaryStore implements PersonalDictionaryStore {
  constructor(private fs: TauriFsPort, private path = "personal-dictionary.txt") {}

  async read(): Promise<string[]> {
    const raw = await this.fs.readFile(this.path);
    if (!raw) return [];
    try { return parseWordList(dec.decode(raw)); } catch { return []; }
  }

  async write(words: string[]): Promise<void> {
    await writeTauriFileAtomic(this.fs, this.path, new TextEncoder().encode(serializeWordList(words)));
  }
}
