import { useState } from "react";
import { Checkbox, ConfirmDialog, Select, Switch } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { LANGUAGES, type Language } from "../domain/languages";
import { isSpanishLang, resolveAllowEnglish, resolvePrimaryLang, validLangs, type SpellSettings } from "../domain/spellSettings";

const LABEL: Record<Language, string> = { "es-MX": "spell.lang.esMX", "es-ES": "spell.lang.esES", "en-US": "spell.lang.enUS", "en-GB": "spell.lang.enGB" };

export function SpellSettingsPanel({ settings, onChange }: { settings: SpellSettings; onChange: (s: SpellSettings) => void }) {
  const { t } = useTranslation();
  const [warn, setWarn] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const primary = resolvePrimaryLang(settings);
  const allowEnglish = resolveAllowEnglish(settings);

  const toggle = (lang: Language) => {
    const has = settings.langs.includes(lang);
    const next = validLangs(has ? settings.langs.filter((l) => l !== lang) : [...settings.langs, lang]);
    if (next.length === 0) { setWarn(true); return; }
    setWarn(false);
    onChange({ ...settings, langs: next });
  };

  const changePrimary = (val: string) => {
    const nextPrimary = val as Language;
    const nextLangs = settings.langs.includes(nextPrimary) ? settings.langs : validLangs([nextPrimary, ...settings.langs]);
    onChange({ ...settings, primaryLang: nextPrimary, langs: nextLangs });
  };

  const toggleCloud = (next: boolean) => {
    if (next && settings.cloudConsentAccepted !== true) {
      setConsentOpen(true);
      return;
    }
    onChange({ ...settings, cloudGrammar: next });
  };

  return (
    <section aria-label={t("spell.settings.title")} className="flex flex-col gap-3">
      <h3>{t("spell.settings.title")}</h3>
      <Switch label={t("spell.settings.enabled")} checked={settings.enabled} onChange={() => onChange({ ...settings, enabled: !settings.enabled })} />
      <fieldset disabled={!settings.enabled} className="flex flex-col gap-2">
        <legend>{t("spell.settings.languages")}</legend>
        <Select
          label={t("spell.settings.primaryLang")}
          value={primary}
          onChange={changePrimary}
          options={LANGUAGES.map((l) => ({ value: l, label: t(LABEL[l]) }))}
        />
        {isSpanishLang(primary) && (
          <Checkbox
            label={t("spell.settings.allowEnglish")}
            checked={allowEnglish}
            onChange={() => onChange({ ...settings, allowEnglish: !allowEnglish })}
          />
        )}
        <Checkbox label={t("spell.settings.autoCorrect")} checked={settings.autoCorrect !== false} onChange={() => onChange({ ...settings, autoCorrect: settings.autoCorrect === false })} />
        <Switch label={t("spell.settings.cloudGrammar")} checked={settings.cloudGrammar === true} onChange={toggleCloud} />
        {LANGUAGES.map((l) => (
          <Checkbox key={l} label={t(LABEL[l])} checked={settings.langs.includes(l)} onChange={() => toggle(l)} />
        ))}
        {warn && <p role="alert">{t("spell.settings.atLeastOne")}</p>}
      </fieldset>
      <ConfirmDialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        tone="primary"
        title={t("spell.settings.cloudConsentTitle")}
        description={t("spell.settings.cloudConsentBody")}
        confirmLabel={t("spell.settings.cloudConsentConfirm")}
        cancelLabel={t("spell.settings.cloudConsentCancel")}
        onConfirm={() => {
          setConsentOpen(false);
          onChange({ ...settings, cloudGrammar: true, cloudConsentAccepted: true });
        }}
      />
    </section>
  );
}
