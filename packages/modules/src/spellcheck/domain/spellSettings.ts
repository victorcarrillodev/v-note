import { LANGUAGES, type Language } from "./languages";

export interface SpellSettings { enabled: boolean; langs: Language[] }

export const DEFAULT_SPELL_SETTINGS: SpellSettings = { enabled: true, langs: ["es-MX", "en-US"] };

/** Idiomas válidos, sin repetir y en el orden del catálogo; vacío si no hay ninguno. */
export function validLangs(list: readonly unknown[]): Language[] {
  return LANGUAGES.filter((l) => list.includes(l));
}

export function parseSpellSettings(raw: string | null): SpellSettings {
  try {
    const p = JSON.parse(raw ?? "null") as { enabled?: unknown; langs?: unknown } | null;
    if (!p || typeof p !== "object") return { ...DEFAULT_SPELL_SETTINGS };
    const langs = Array.isArray(p.langs) ? validLangs(p.langs) : [];
    return { enabled: p.enabled !== false, langs: langs.length ? langs : [...DEFAULT_SPELL_SETTINGS.langs] };
  } catch {
    return { ...DEFAULT_SPELL_SETTINGS };
  }
}

export const serializeSpellSettings = (s: SpellSettings): string => JSON.stringify({ enabled: s.enabled, langs: validLangs(s.langs) });

/** Idiomas con los que se revisa una página: el override de la página gana al ajuste global; apagado = ninguno. */
export function effectiveLangs(settings: SpellSettings, pageOverride?: readonly string[]): Language[] {
  if (!settings.enabled) return [];
  const own = pageOverride ? validLangs(pageOverride) : [];
  return own.length ? own : [...settings.langs];
}
