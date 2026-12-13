import { useId } from "react";
import { Radio } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { Language } from "../domain/languages";
import { choiceOf, langsForChoice, type PageChoice } from "../domain/pageChoice";

const CHOICES: PageChoice[] = ["global", "es", "en", "both"];

export interface PageSpellSelectProps {
  value: readonly Language[] | undefined;
  globalLangs: readonly Language[];
  onChange: (langs: Language[] | undefined) => void;
}

export function PageSpellSelect({ value, globalLangs, onChange }: PageSpellSelectProps) {
  const { t } = useTranslation();
  const name = useId();
  const current = choiceOf(value);
  return (
    <fieldset>
      <legend>{t("spell.page.label")}</legend>
      {CHOICES.map((c) => (
        <label key={c}>
          <Radio name={name} checked={current === c} onChange={() => onChange(langsForChoice(c, globalLangs))} />
          {t(`spell.page.${c}`)}
        </label>
      ))}
    </fieldset>
  );
}
