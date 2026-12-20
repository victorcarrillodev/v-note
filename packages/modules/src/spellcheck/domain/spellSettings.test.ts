// T-17/T-18 (S3,S4): ajuste global de idiomas y override por página.
import { describe, it, expect } from "vitest";
import { DEFAULT_SPELL_SETTINGS, parseSpellSettings, serializeSpellSettings, effectiveLangs, effectiveSpellConfig } from "./spellSettings";

describe("parseSpellSettings", () => {
  it("sin datos o dañado devuelve el predeterminado (es-MX + en-US, activo)", () => {
    expect(parseSpellSettings(null)).toEqual(DEFAULT_SPELL_SETTINGS);
    expect(parseSpellSettings("{no json")).toEqual(DEFAULT_SPELL_SETTINGS);
    expect(DEFAULT_SPELL_SETTINGS).toEqual({ enabled: true, primaryLang: "es-MX", allowEnglish: true, autoCorrect: true, langs: ["es-MX", "en-US"] });
  });
  it("ida y vuelta con es, en, ambos y variantes", () => {
    for (const langs of [["es-ES"], ["en-GB"], ["es-MX", "en-US"], ["es-ES", "en-GB"]] as const) {
      const s = { enabled: true, primaryLang: langs[0], allowEnglish: langs.some((l) => l.startsWith("en-")), autoCorrect: true, langs: [...langs] };
      expect(parseSpellSettings(serializeSpellSettings(s))).toEqual(s);
    }
  });
  it("conserva autoCorrect=false y por defecto es true", () => {
    expect(parseSpellSettings('{"enabled":true,"langs":["es-MX"]}').autoCorrect).toBe(true);
    expect(parseSpellSettings('{"enabled":true,"autoCorrect":false,"langs":["es-MX"]}').autoCorrect).toBe(false);
    expect(parseSpellSettings(serializeSpellSettings({ enabled: true, autoCorrect: false, langs: ["es-MX"] })).autoCorrect).toBe(false);
  });
  it("descarta idiomas inválidos y repetidos; si no queda ninguno usa el predeterminado", () => {
    expect(parseSpellSettings('{"enabled":true,"langs":["en-US","xx","en-US"]}').langs).toEqual(["en-US"]);
    expect(parseSpellSettings('{"enabled":true,"langs":["xx"]}').langs).toEqual(["es-MX", "en-US"]);
  });
  it("conserva enabled=false", () => {
    expect(parseSpellSettings('{"enabled":false,"langs":["es-MX"]}').enabled).toBe(false);
  });
});

describe("effectiveLangs", () => {
  const global = { enabled: true, langs: ["es-MX", "en-US"] as const };
  it("sin override usa el global", () => {
    expect(effectiveLangs({ ...global, langs: [...global.langs] })).toEqual(["es-MX", "en-US"]);
  });
  it("el override de la página gana al global", () => {
    expect(effectiveLangs({ ...global, langs: [...global.langs] }, ["en-GB"])).toEqual(["en-GB"]);
  });
  it("un override vacío o inválido se ignora", () => {
    expect(effectiveLangs({ ...global, langs: [...global.langs] }, [])).toEqual(["es-MX", "en-US"]);
    expect(effectiveLangs({ ...global, langs: [...global.langs] }, ["zz"])).toEqual(["es-MX", "en-US"]);
  });
  it("con el corrector apagado no hay idiomas activos", () => {
    expect(effectiveLangs({ enabled: false, langs: ["es-MX"] }, ["en-US"])).toEqual([]);
  });
});

describe("migración y flags de nube / solo español", () => {
  it("migra spanishOnly legado y conserva cloudGrammar/cloudConsentAccepted", () => {
    expect(parseSpellSettings('{"enabled":true,"spanishOnly":true,"langs":["es-MX","en-US"]}').allowEnglish).toBe(false);
    const saved = serializeSpellSettings({ enabled: true, langs: ["es-MX"], cloudGrammar: true, cloudConsentAccepted: true });
    expect(parseSpellSettings(saved)).toMatchObject({ cloudGrammar: true, cloudConsentAccepted: true });
  });
  it("effectiveSpellConfig aplica spanishOnly y noCloud por página", () => {
    const cfg = effectiveSpellConfig(
      { enabled: true, primaryLang: "es-MX", allowEnglish: true, cloudGrammar: true, langs: ["es-MX", "en-US"] },
      undefined,
      { spanishOnly: true, noCloud: true },
    );
    expect(cfg.allowEnglish).toBe(false);
    expect(cfg.allowCloud).toBe(false);
  });
});
