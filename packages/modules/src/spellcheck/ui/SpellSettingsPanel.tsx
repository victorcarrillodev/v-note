import { useState } from "react";
import { Checkbox, Switch } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { LANGUAGES, type Language } from "../domain/languages";
import { validLangs, type SpellSettings } from "../domain/spellSettings";

const LABEL: Record<Language, string> = { "es-MX": "spell.lang.esMX", "es-ES": "spell.lang.esES", "en-US": "spell.lang.enUS", "en-GB": "spell.lang.enGB" };

export function SpellSettingsPanel({ settings, onChange }: { settings: SpellSettings; onChange: (s: SpellSettings) => void }) {
  const { t } = useTranslation();
  const [warn, setWarn] = useState(false);
  const toggle = (lang: Language) => {
    const has = settings.langs.includes(lang);
    const next = validLangs(has ? settings.langs.filter((l) => l !== lang) : [...settings.langs, lang]);
    if (next.length === 0) { setWarn(true); return; }
    setWarn(false);
    onChange({ ...settings, langs: next });
  };
  return (
    <section aria-label={t("spell.settings.title")}>
      <h3>{t("spell.settings.title")}</h3>
      <Switch label={t("spell.settings.enabled")} checked={settings.enabled} onChange={() => onChange({ ...settings, enabled: !settings.enabled })} />
      <fieldset disabled={!settings.enabled}>
        <legend>{t("spell.settings.languages")}</legend>
        {LANGUAGES.map((l) => (
          <Checkbox key={l} label={t(LABEL[l])} checked={settings.langs.includes(l)} onChange={() => toggle(l)} />
        ))}
        {warn && <p role="alert">{t("spell.settings.atLeastOne")}</p>}
      </fieldset>
    </section>
  );
}
