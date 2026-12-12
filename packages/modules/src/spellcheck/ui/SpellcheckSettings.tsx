import { useState } from "react";
import { loadSpellSettings, saveSpellSettings, type PrefsLike } from "../application/spellPrefs";
import type { SpellSettings } from "../domain/spellSettings";
import { useSpellcheckServices } from "./SpellcheckContext";
import { SpellSettingsPanel } from "./SpellSettingsPanel";
import { PersonalDictionaryPanel } from "./PersonalDictionaryPanel";

/** Sección de Ajustes del corrector: idiomas y diccionario personal. No se muestra si la app no trae corrector. */
export function SpellcheckSettings({ preferences }: { preferences: PrefsLike }) {
  const services = useSpellcheckServices();
  const [settings, setSettings] = useState<SpellSettings>(() => loadSpellSettings(preferences));
  if (!services) return null;
  const change = (s: SpellSettings) => { saveSpellSettings(preferences, s); setSettings(s); };
  return (
    <>
      <SpellSettingsPanel settings={settings} onChange={change} />
      <PersonalDictionaryPanel dictionary={services.personal} />
    </>
  );
}
