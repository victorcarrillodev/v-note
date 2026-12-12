import { parseSpellSettings, serializeSpellSettings, type SpellSettings } from "../domain/spellSettings";

/** Lo mínimo que se necesita del almacén de preferencias del dispositivo (lo cumple `PreferenceStore`). */
export interface PrefsLike { get(key: string): string | null; set(key: string, value: string): void }

const KEY = "spellcheck";
const listeners = new Set<(s: SpellSettings) => void>();

/** Avisa cuando se guarda el ajuste, para que los editores abiertos vuelvan a revisar. Devuelve cómo cancelar. */
export function onSpellSettingsChanged(listener: (s: SpellSettings) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const loadSpellSettings = (prefs: PrefsLike): SpellSettings => parseSpellSettings(prefs.get(KEY));

export function saveSpellSettings(prefs: PrefsLike, s: SpellSettings): void {
  prefs.set(KEY, serializeSpellSettings(s));
  for (const l of listeners) l(s);
}
