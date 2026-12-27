import { useTranslation } from "react-i18next";
import { Dropdown } from "@vnote/shared/design";
import { CODE_LANGUAGES, findLanguage } from "./languages";

export function useLanguageLabel(): (value: string) => string {
  const { t } = useTranslation();
  return (value) => (value === "text" ? t("editor.codeText") : findLanguage(value)?.label ?? value);
}

/** Lenguaje de un bloque o archivo de código; sin `onChange`, solo texto. Uno desconocido se conserva como opción. */
export function CodeLanguageField({ language, disabled = false, onChange }: { language: string; disabled?: boolean; onChange?: (language: string) => void }) {
  const { t } = useTranslation();
  const label = useLanguageLabel();
  const found = findLanguage(language);
  const value = found ? found.value : language || "text";
  if (!onChange) return <span data-code-language="" className="px-1 text-[var(--c-text-muted)]">{label(value)}</span>;
  return (
    <Dropdown data-code-language="" aria-label={t("editor.codeLanguage")} value={value} disabled={disabled} size="sm" className="!h-7 shrink-0" onChange={(e) => onChange(e.target.value)}>
      {CODE_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{label(l.value)}</option>)}
      {!found && value !== "text" ? <option value={value}>{value}</option> : null}
    </Dropdown>
  );
}
