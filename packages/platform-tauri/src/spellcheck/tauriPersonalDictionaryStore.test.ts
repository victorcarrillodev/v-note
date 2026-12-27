// T-11 (S6): la lista personal vive en un archivo local, escrito de forma atómica.
import { describe, it, expect } from "vitest";
import { personalDictionaryStoreContract } from "@vnote/modules/spellcheck/contract/personalDictionaryStore";
import { TauriPersonalDictionaryStore } from "./tauriPersonalDictionaryStore";
import type { TauriFsPort } from "../backup/tauriSyncStateStore";

function fakeFs() {
  const files = new Map<string, Uint8Array>(); const ops: string[] = [];
  const fs: TauriFsPort = {
    async readFile(p) { const b = files.get(p); return b ? new Uint8Array(b) : null; },
    async writeFile(p, b) { ops.push(`write:${p}`); files.set(p, new Uint8Array(b)); },
    async renameFile(a, b) { ops.push(`rename:${a}->${b}`); files.set(b, files.get(a)!); files.delete(a); },
    async removeFile(p) { files.delete(p); },
  };
  return { fs, files, ops };
}

personalDictionaryStoreContract("tauri", () => {
  const { fs } = fakeFs();
  return { open: () => new TauriPersonalDictionaryStore(fs) };
});

describe("TauriPersonalDictionaryStore", () => {
  it("escribe en temporal y renombra; el archivo es .txt ordenado", async () => {
    const { fs, files, ops } = fakeFs();
    await new TauriPersonalDictionaryStore(fs, "personal-dictionary.txt").write(["vite", "tauri"]);
    expect(ops).toEqual(["write:personal-dictionary.txt.tmp", "rename:personal-dictionary.txt.tmp->personal-dictionary.txt"]);
    expect(new TextDecoder().decode(files.get("personal-dictionary.txt"))).toBe("tauri\nvite\n");
  });
  it("un archivo ilegible (UTF-8 inválido) se trata como si no existiera: vacío se sincronizaría como «se quitaron todas»", async () => {
    const { fs, files } = fakeFs();
    files.set("personal-dictionary.txt", new Uint8Array([0xff, 0xfe, 0xfd]));
    expect(await new TauriPersonalDictionaryStore(fs).read()).toBeNull();
  });
});
