import { parseSpellSettings, serializeSpellSettings, type SpellSettings } from "../domain/spellSettings";
import { createAutoCorrectLearning, parseAutoCorrectSkip, serializeAutoCorrectSkip } from "../domain/autoCorrectLearning";

/** Lo mínimo que se necesita del almacén de preferencias del dispositivo (lo cumple `PreferenceStore`). */
export interface PrefsLike { get(key: string): string | null; set(key: string, value: string): void }

const KEY = "spellcheck";
export const AUTO_CORRECT_SKIP_KEY = "spellAutoCorrectSkip";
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

export interface AutoCorrectSkipStore {
  isSuppressed(word: string): boolean;
  recordRevert(word: string): boolean;
  list(): string[];
  reload(): void;
}

export const loadAutoCorrectSkip = (prefs: PrefsLike): string[] =>
  parseAutoCorrectSkip(prefs.get(AUTO_CORRECT_SKIP_KEY));

export function saveAutoCorrectSkip(prefs: PrefsLike, words: Iterable<string>): void {
  prefs.set(AUTO_CORRECT_SKIP_KEY, serializeAutoCorrectSkip(words));
}

export function createAutoCorrectSkipStore(prefs: PrefsLike): AutoCorrectSkipStore {
  const learner = createAutoCorrectLearning(loadAutoCorrectSkip(prefs));
  return {
    isSuppressed: (word) => learner.isSuppressed(word),
    recordRevert(word) {
      const res = learner.recordRevert(word);
      if (res.suppressedNow) saveAutoCorrectSkip(prefs, res.list);
      return res.suppressedNow;
    },
    list: () => learner.list(),
    reload: () => learner.replaceAll(loadAutoCorrectSkip(prefs)),
  };
}
