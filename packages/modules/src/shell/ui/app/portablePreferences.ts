import type { i18n as I18n } from "i18next";
import { isPaletteId, loadSavedAccents, parseSavedAccents, saveSavedAccents } from "@vnote/shared/design";
import type { PortablePreferenceKey } from "@vnote/modules/backup";
import { applyAppearance, applyTheme, loadAppearance, parseThemeMode, type PreferenceStore, type useTheme } from "@vnote/modules/settings/ui";

/** Preferencias que viajan con el respaldo; cambiarlas avisa al modo continuo. */
export const TRACKED_PORTABLE_PREF_KEYS = new Set([
  "theme",
  "accent",
  "lang",
  "language",
  "font",
  "density",
  "editorPrefs",
  "unsplashEnabled",
  "unsplash.enabled",
  "spellAutoCorrectSkip",
  "savedAccents",
]);

export function readPortablePreferences(preferences: PreferenceStore): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const theme = preferences.get("theme");
  if (theme !== null) out.theme = theme;
  const accent = preferences.get("accent");
  if (accent !== null) out.accent = accent;
  const lang = preferences.get("language") ?? preferences.get("lang");
  if (lang !== null) out.lang = lang;
  const font = preferences.get("font");
  if (font !== null) out.font = font;
  const density = preferences.get("density");
  if (density !== null) out.density = density;
  const editorPrefs = preferences.get("editorPrefs");
  if (editorPrefs !== null) {
    try { out.editorPrefs = JSON.parse(editorPrefs); } catch { out.editorPrefs = editorPrefs; }
  }
  const unsplash = preferences.get("unsplashEnabled") ?? preferences.get("unsplash.enabled");
  if (unsplash !== null) out.unsplashEnabled = unsplash === "1" || unsplash === "true";
  const skipRaw = preferences.get("spellAutoCorrectSkip");
  if (skipRaw !== null) {
    try { out.spellAutoCorrectSkip = JSON.parse(skipRaw); } catch { /* formato inválido: se omite */ }
  }
  const savedAccentsRaw = preferences.get("savedAccents");
  if (savedAccentsRaw !== null) {
    try { out.savedAccents = parseSavedAccents(JSON.parse(savedAccentsRaw)); } catch { /* formato inválido */ }
  } else {
    const localSaved = loadSavedAccents();
    if (localSaved.length > 0) out.savedAccents = localSaved;
  }
  return out;
}

function isValidThemeValue(value: unknown): value is string {
  return typeof value === "string" && (value === "system" || value === "light" || value === "dark" || isPaletteId(value));
}

function normalizeLang(value: unknown): "es-MX" | "en" | null {
  if (value === "en") return "en";
  if (value === "es" || value === "es-MX") return "es-MX";
  return null;
}

function dispatchStoragePreference(key: string, value: string | null): void {
  if (typeof window === "undefined" || typeof StorageEvent !== "function") return;
  try {
    window.dispatchEvent(new StorageEvent("storage", { key: `vnote:${key}`, newValue: value }));
  } catch {
    // Entornos sin soporte completo de StorageEvent
  }
}

/** Aplica las preferencias portables que llegan del respaldo, validando cada valor, y avisa a las demás ventanas. */
export function applyPortablePreferences(
  prefs: Partial<Record<PortablePreferenceKey, unknown>>,
  { theme, preferences, i18n }: { theme: ReturnType<typeof useTheme>; preferences: PreferenceStore; i18n: I18n },
): void {
  const changedKeys: string[] = [];
  if (isValidThemeValue(prefs.theme)) {
    theme.setMode(parseThemeMode(prefs.theme));
    const systemDark = (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) || false;
    applyTheme(document.documentElement, prefs.theme, systemDark);
    changedKeys.push("theme");
  }
  if (typeof prefs.accent === "string") {
    preferences.set("accent", prefs.accent);
    changedKeys.push("accent");
  }
  if (typeof prefs.font === "string" && ["sans", "serif", "mono"].includes(prefs.font)) {
    preferences.set("font", prefs.font);
    changedKeys.push("font");
  }
  if (typeof prefs.density === "string" && ["comfortable", "compact"].includes(prefs.density)) {
    preferences.set("density", prefs.density);
    changedKeys.push("density");
  }
  if (changedKeys.includes("font") || changedKeys.includes("density")) {
    applyAppearance(document.documentElement, loadAppearance(preferences));
  }
  const nextLang = normalizeLang(prefs.lang);
  if (nextLang) {
    preferences.set("language", nextLang);
    preferences.set("lang", nextLang);
    void i18n.changeLanguage(nextLang);
    changedKeys.push("language");
  }
  if (prefs.editorPrefs !== undefined) {
    preferences.set("editorPrefs", typeof prefs.editorPrefs === "string" ? prefs.editorPrefs : JSON.stringify(prefs.editorPrefs));
    changedKeys.push("editorPrefs");
  }
  if (typeof prefs.unsplashEnabled === "boolean") {
    preferences.set("unsplash.enabled", prefs.unsplashEnabled ? "1" : "0");
    preferences.set("unsplashEnabled", String(prefs.unsplashEnabled));
    changedKeys.push("unsplash.enabled");
  }
  if (Array.isArray(prefs.spellAutoCorrectSkip)) {
    const clean = [...new Set(prefs.spellAutoCorrectSkip.filter((x): x is string => typeof x === "string").map((x) => x.trim().toLowerCase()).filter(Boolean))].sort();
    preferences.set("spellAutoCorrectSkip", JSON.stringify(clean));
    changedKeys.push("spellAutoCorrectSkip");
  }
  if (prefs.savedAccents !== undefined) {
    const parsed = parseSavedAccents(prefs.savedAccents);
    saveSavedAccents(parsed);
    preferences.set("savedAccents", JSON.stringify(parsed));
    changedKeys.push("savedAccents");
  }
  for (const key of changedKeys) {
    dispatchStoragePreference(key, preferences.get(key));
  }
}
