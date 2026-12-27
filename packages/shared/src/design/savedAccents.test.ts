import { describe, expect, it, vi } from "vitest";
import { MAX_SAVED_ACCENTS, type CustomAccent } from "./accents";
import {
  SAVED_ACCENTS_EVENT,
  SAVED_ACCENTS_KEY,
  addSavedAccent,
  loadSavedAccents,
  parseSavedAccents,
  removeSavedAccent,
  renameSavedAccent,
  saveSavedAccents,
  updateSavedAccent,
} from "./savedAccents";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("savedAccents (RF-88)", () => {
  it("parsea formato legado de strings, objetos con nombre, deduplica, recorta y limita a 64", () => {
    const longName = "A".repeat(60);
    const many = Array.from({ length: 70 }, (_, i) => `#${i.toString(16).padStart(6, "0")}`);
    expect(parseSavedAccents(many)).toHaveLength(MAX_SAVED_ACCENTS);

    const parsed = parseSavedAccents([
      "#AABBCC",
      { value: "#aabbcc", name: "Duplicado" },
      { value: "#112233~#445566", name: `  ${longName}  ` },
      { value: "#778899", name: "   " },
      "not-a-color",
      { value: "bad" },
    ]);

    expect(parsed).toEqual([
      { value: "#aabbcc" },
      { value: "#112233~#445566", name: "A".repeat(40) },
      { value: "#778899" },
    ]);
  });

  it("agrega, renombra, actualiza, elimina y persiste en storage", () => {
    const storage = createMemoryStorage();
    expect(loadSavedAccents(storage)).toEqual([]);

    addSavedAccent("#112233", "Azul noche", storage);
    addSavedAccent("#445566~#778899", undefined, storage);
    expect(loadSavedAccents(storage)).toEqual([
      { value: "#112233", name: "Azul noche" },
      { value: "#445566~#778899" },
    ]);

    renameSavedAccent("#112233", "Azul profundo", storage);
    expect(loadSavedAccents(storage)[0]).toEqual({ value: "#112233", name: "Azul profundo" });

    updateSavedAccent("#112233", "#112244", "Azul nuevo", storage);
    expect(loadSavedAccents(storage)).toEqual([
      { value: "#112244", name: "Azul nuevo" },
      { value: "#445566~#778899" },
    ]);

    removeSavedAccent("#112244", storage);
    expect(loadSavedAccents(storage)).toEqual([{ value: "#445566~#778899" }]);

    saveSavedAccents([{ value: "#abcdef" as CustomAccent, name: "Cielo" }], storage);
    expect(JSON.parse(storage.getItem(SAVED_ACCENTS_KEY)!)).toEqual([
      { value: "#abcdef", name: "Cielo" },
    ]);
  });

  it("despacha evento SAVED_ACCENTS_EVENT en window al mutar", () => {
    const storage = createMemoryStorage();
    const listener = vi.fn();
    window.addEventListener(SAVED_ACCENTS_EVENT, listener);
    try {
      addSavedAccent("#123456", "Test", storage);
      renameSavedAccent("#123456", "Renamed", storage);
      updateSavedAccent("#123456", "#654321", undefined, storage);
      removeSavedAccent("#654321", storage);
      expect(listener).toHaveBeenCalledTimes(4);
    } finally {
      window.removeEventListener(SAVED_ACCENTS_EVENT, listener);
    }
  });
});
