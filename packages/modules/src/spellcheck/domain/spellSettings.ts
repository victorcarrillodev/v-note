import { LANGUAGES, type Language } from "./languages";

export interface SpellSettings {
  enabled: boolean;
  langs: Language[];
  /** Idioma principal para la revisión (por defecto español de México). */
  primaryLang?: Language;
  /** Cuando el idioma principal es español, permite palabras en inglés sin marcarlas como error. */
  allowEnglish?: boolean;
  /** Corrige al escribir errores seguros (ES/EN) y mayúscula inicial. Encendido por defecto. */
  autoCorrect?: boolean;
  /** Activa gramática avanzada opcional en la nube (LanguageTool Cloud). Apagado por defecto. */
  cloudGrammar?: boolean;
  /** Marca que la persona aceptó el aviso de privacidad de la nube. */
  cloudConsentAccepted?: boolean;
}

export const DEFAULT_SPELL_SETTINGS: SpellSettings = {
  enabled: true,
  primaryLang: "es-MX",
  allowEnglish: true,
  autoCorrect: true,
  langs: ["es-MX", "en-US"],
};

export const isSpanishLang = (l: Language): boolean => l === "es-MX" || l === "es-ES";
export const isEnglishLang = (l: Language): boolean => l === "en-US" || l === "en-GB";

/** Idiomas válidos, sin repetir y en el orden del catálogo; vacío si no hay ninguno. */
export function validLangs(list: readonly unknown[]): Language[] {
  return LANGUAGES.filter((l) => list.includes(l));
}

export function resolvePrimaryLang(s: Pick<SpellSettings, "primaryLang" | "langs">): Language {
  if (s.primaryLang && LANGUAGES.includes(s.primaryLang)) return s.primaryLang;
  return s.langs.find(isSpanishLang) ?? s.langs[0] ?? "es-MX";
}

export function resolveAllowEnglish(s: Pick<SpellSettings, "allowEnglish" | "langs">): boolean {
  return s.allowEnglish !== undefined ? s.allowEnglish : s.langs.some(isEnglishLang);
}

export function parseSpellSettings(raw: string | null): SpellSettings {
  try {
    const p = JSON.parse(raw ?? "null") as {
      enabled?: unknown;
      langs?: unknown;
      primaryLang?: unknown;
      allowEnglish?: unknown;
      spanishOnly?: unknown;
      autoCorrect?: unknown;
      cloudGrammar?: unknown;
      cloudConsentAccepted?: unknown;
    } | null;
    if (!p || typeof p !== "object") return { ...DEFAULT_SPELL_SETTINGS, langs: [...DEFAULT_SPELL_SETTINGS.langs] };
    const langs = Array.isArray(p.langs) ? validLangs(p.langs) : [];
    const resolvedLangs = langs.length ? langs : [...DEFAULT_SPELL_SETTINGS.langs];
    const primaryLang = typeof p.primaryLang === "string" && LANGUAGES.includes(p.primaryLang as Language)
      ? (p.primaryLang as Language)
      : (resolvedLangs.find(isSpanishLang) ?? resolvedLangs[0] ?? "es-MX");
    const allowEnglish = typeof p.allowEnglish === "boolean"
      ? p.allowEnglish
      : (p.spanishOnly === true ? false : true);
    const autoCorrect = p.autoCorrect !== false;
    return {
      enabled: p.enabled !== false,
      primaryLang,
      allowEnglish,
      autoCorrect,
      ...(p.cloudGrammar === true ? { cloudGrammar: true } : {}),
      ...(p.cloudConsentAccepted === true ? { cloudConsentAccepted: true } : {}),
      langs: resolvedLangs,
    };
  } catch {
    return { ...DEFAULT_SPELL_SETTINGS, langs: [...DEFAULT_SPELL_SETTINGS.langs] };
  }
}

export const serializeSpellSettings = (s: SpellSettings): string => JSON.stringify({
  enabled: s.enabled,
  primaryLang: resolvePrimaryLang(s),
  allowEnglish: resolveAllowEnglish(s),
  autoCorrect: s.autoCorrect !== false,
  ...(s.cloudGrammar === true ? { cloudGrammar: true } : {}),
  ...(s.cloudConsentAccepted === true ? { cloudConsentAccepted: true } : {}),
  langs: validLangs(s.langs),
});

/** Idiomas con los que se revisa una página: el override de la página gana al ajuste global; apagado = ninguno. */
export function effectiveLangs(settings: SpellSettings, pageOverride?: readonly string[]): Language[] {
  if (!settings.enabled) return [];
  const own = pageOverride ? validLangs(pageOverride) : [];
  return own.length ? own : [...settings.langs];
}

export interface EffectiveSpellConfig {
  primaryLang: Language | null;
  langs: Language[];
  englishLangs: Language[];
  allowEnglish: boolean;
  allowCloud: boolean;
}

export interface PageSpellFlags {
  spanishOnly?: boolean | undefined;
  noCloud?: boolean | undefined;
}

/** Configuración resuelta para una página: distingue idioma principal, inglés permitido y nube. */
export function effectiveSpellConfig(
  settings: SpellSettings,
  pageOverride?: readonly string[],
  pageOpts?: PageSpellFlags,
): EffectiveSpellConfig {
  const langs = effectiveLangs(settings, pageOverride);
  if (langs.length === 0) return { primaryLang: null, langs: [], englishLangs: [], allowEnglish: false, allowCloud: false };
  const own = pageOverride ? validLangs(pageOverride) : [];
  const hasOverride = own.length > 0;
  const globalPrimary = resolvePrimaryLang(settings);
  const primaryLang = hasOverride
    ? (own.includes(globalPrimary) ? globalPrimary : own[0]!)
    : (langs.includes(globalPrimary) ? globalPrimary : langs[0]!);
  const allowEnglish = pageOpts?.spanishOnly === true
    ? false
    : (isSpanishLang(primaryLang) ? resolveAllowEnglish(settings) : false);
  const activeEn = langs.filter(isEnglishLang);
  const englishLangs: Language[] = isSpanishLang(primaryLang) ? (activeEn.length ? activeEn : ["en-US", "en-GB"]) : [];
  const allowCloud = settings.enabled && settings.cloudGrammar === true && pageOpts?.noCloud !== true;
  return { primaryLang, langs, englishLangs, allowEnglish, allowCloud };
}
