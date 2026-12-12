// T-10 (S6): la lista personal persiste en localStorage y degrada a memoria si está bloqueado.
import { describe, it, expect } from "vitest";
import { personalDictionaryStoreContract } from "@vnote/modules/spellcheck/contract/personalDictionaryStore";
import { WebPersonalDictionaryStore } from "./webPersonalDictionaryStore";
import type { WebStorageLike } from "../backup/webSyncStateStore";

const memoryStorage = (): WebStorageLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

personalDictionaryStoreContract("web", () => {
  const storage = memoryStorage();
  return { open: () => new WebPersonalDictionaryStore(storage) };
});

describe("WebPersonalDictionaryStore", () => {
  it("guarda en formato .txt (una palabra por línea, ordenada)", async () => {
    const storage = memoryStorage();
    await new WebPersonalDictionaryStore(storage).write(["vite", "tauri"]);
    expect(storage.data.get("vnote:personal_dictionary")).toBe("tauri\nvite\n");
  });
  it("si el almacenamiento falla al escribir, sigue funcionando en memoria", async () => {
    const broken: WebStorageLike = { getItem: () => null, setItem: () => { throw new Error("cuota"); }, removeItem: () => {} };
    const s = new WebPersonalDictionaryStore(broken);
    await s.write(["tauri"]);
    expect(await s.read()).toEqual(["tauri"]);
  });
  it("sin almacenamiento (null) usa memoria", async () => {
    const s = new WebPersonalDictionaryStore(null);
    await s.write(["a"]);
    expect(await s.read()).toEqual(["a"]);
  });
});
