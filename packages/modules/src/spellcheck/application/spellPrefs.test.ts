// T-17 (S3): el ajuste global persiste en las preferencias del dispositivo.
import { describe, it, expect } from "vitest";
import {
  AUTO_CORRECT_SKIP_KEY,
  createAutoCorrectSkipStore,
  loadAutoCorrectSkip,
  loadSpellSettings,
  saveAutoCorrectSkip,
  saveSpellSettings,
  onSpellSettingsChanged,
} from "./spellPrefs";

const memory = () => { const m = new Map<string, string>(); return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };

describe("spellPrefs", () => {
  it("sin nada guardado carga el predeterminado", () => {
    expect(loadSpellSettings(memory())).toEqual({ enabled: true, primaryLang: "es-MX", allowEnglish: true, autoCorrect: true, langs: ["es-MX", "en-US"] });
  });
  it("guarda y vuelve a cargar", () => {
    const p = memory();
    saveSpellSettings(p, { enabled: false, langs: ["en-GB"] });
    expect(loadSpellSettings(p)).toEqual({ enabled: false, primaryLang: "en-GB", allowEnglish: true, autoCorrect: true, langs: ["en-GB"] });
  });
  it("avisa del cambio a los suscriptores y se puede cancelar", () => {
    const seen: unknown[] = [];
    const off = onSpellSettingsChanged((s) => seen.push(s));
    saveSpellSettings(memory(), { enabled: true, langs: ["es-MX"] });
    off();
    saveSpellSettings(memory(), { enabled: false, langs: ["es-MX"] });
    expect(seen).toEqual([{ enabled: true, langs: ["es-MX"] }]);
  });
  it("persiste palabras suprimidas de autocorrección tras 2 reversiones", () => {
    const p = memory();
    const store = createAutoCorrectSkipStore(p);
    expect(store.recordRevert("Tambien")).toBe(false);
    expect(loadAutoCorrectSkip(p)).toEqual([]);
    expect(store.recordRevert("tambien")).toBe(true);
    expect(p.get(AUTO_CORRECT_SKIP_KEY)).toBe('["tambien"]');
    const reloaded = createAutoCorrectSkipStore(p);
    expect(reloaded.isSuppressed("tambien")).toBe(true);
    saveAutoCorrectSkip(p, ["aqui"]);
    reloaded.reload();
    expect(reloaded.list()).toEqual(["aqui"]);
  });
});
