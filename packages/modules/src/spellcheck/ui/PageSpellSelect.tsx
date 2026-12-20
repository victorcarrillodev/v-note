import { useId } from "react";
import { Radio, Switch } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { Language } from "../domain/languages";
import { choiceOf, langsForChoice, type PageChoice } from "../domain/pageChoice";

const CHOICES: PageChoice[] = ["global", "es", "en", "both"];

export interface PageSpellSelectProps {
  value: readonly Language[] | undefined;
  globalLangs: readonly Language[];
  onChange: (langs: Language[] | undefined) => void;
  spanishOnly?: boolean | undefined;
  onSpanishOnlyChange?: ((v: boolean) => void) | undefined;
  noCloud?: boolean | undefined;
  onNoCloudChange?: ((v: boolean) => void) | undefined;
}

export function PageSpellSelect({
  value,
  globalLangs,
  onChange,
  spanishOnly = false,
  onSpanishOnlyChange,
  noCloud = false,
  onNoCloudChange,
}: PageSpellSelectProps) {
  const { t } = useTranslation();
  const name = useId();
  const current = choiceOf(value);
  return (
    <div className="flex flex-col gap-2">
      <fieldset>
        <legend>{t("spell.page.label")}</legend>
        {CHOICES.map((c) => (
          <label key={c}>
            <Radio name={name} checked={current === c} onChange={() => onChange(langsForChoice(c, globalLangs))} />
            {t(`spell.page.${c}`)}
          </label>
        ))}
      </fieldset>
      {onSpanishOnlyChange && (
        <Switch label={t("spell.page.spanishOnly")} checked={spanishOnly} onChange={onSpanishOnlyChange} />
      )}
      {onNoCloudChange && (
        <Switch label={t("spell.page.noCloud")} checked={noCloud} onChange={onNoCloudChange} />
      )}
    </div>
  );
}
