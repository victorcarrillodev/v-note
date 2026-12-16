// T-17 (S3): el ajuste global persiste en las preferencias del dispositivo.
import { describe, it, expect } from "vitest";
import { loadSpellSettings, saveSpellSettings, onSpellSettingsChanged } from "./spellPrefs";

const memory = () => { const m = new Map<string, string>(); return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };

describe("spellPrefs", () => {
  it("sin nada guardado carga el predeterminado", () => {
    expect(loadSpellSettings(memory())).toEqual({ enabled: true, primaryLang: "es-MX", allowEnglish: true, langs: ["es-MX", "en-US"] });
  });
  it("guarda y vuelve a cargar", () => {
    const p = memory();
    saveSpellSettings(p, { enabled: false, langs: ["en-GB"] });
    expect(loadSpellSettings(p)).toEqual({ enabled: false, primaryLang: "en-GB", allowEnglish: true, langs: ["en-GB"] });
  });
  it("avisa del cambio a los suscriptores y se puede cancelar", () => {
    const seen: unknown[] = [];
    const off = onSpellSettingsChanged((s) => seen.push(s));
    saveSpellSettings(memory(), { enabled: true, langs: ["es-MX"] });
    off();
    saveSpellSettings(memory(), { enabled: false, langs: ["es-MX"] });
    expect(seen).toEqual([{ enabled: true, langs: ["es-MX"] }]);
  });
});
