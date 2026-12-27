import { useTranslation } from "react-i18next";
import { Dropdown, Segmented, Switch } from "@vnote/shared/design";
import { CODE_THEMES, useCodeTheme, type CodeThemeId } from "./codeTheme";
import { CODE_FONT_SIZES, CODE_INDENT_SIZES, useCodeViewSettings, type CodeViewSettings } from "./codeViewSettings";

const ROW = "flex items-center justify-between gap-4";

/** Ajustes de la vista completa (RF-54). El tema cambia todos los bloques; lo demás, solo esta vista. */
export function CodeViewSettingsPanel() {
  const { t } = useTranslation();
  const [theme, setTheme] = useCodeTheme();
  const [settings, update] = useCodeViewSettings();
  return (
    <div role="group" aria-label={t("editor.codeView.settings")} className="flex flex-col gap-3">
      <div className={ROW}>
        <span aria-hidden="true">{t("editor.codeTheme")}</span>
        <Dropdown aria-label={t("editor.codeTheme")} value={theme} onChange={(e) => setTheme(e.target.value as CodeThemeId)}>
          {CODE_THEMES.map((c) => <option key={c.value} value={c.value}>{c.value === "auto" ? t("editor.codeThemeAuto") : c.label}</option>)}
        </Dropdown>
      </div>
      <div className={ROW}>
        <span aria-hidden="true">{t("editor.codeView.fontSize")}</span>
        <Dropdown aria-label={t("editor.codeView.fontSize")} value={settings.fontSize} onChange={(e) => update({ fontSize: Number(e.target.value) as CodeViewSettings["fontSize"] })}>
          {CODE_FONT_SIZES.map((size) => <option key={size} value={size}>{`${size} px`}</option>)}
        </Dropdown>
      </div>
      <div className={ROW}>
        <span aria-hidden="true">{t("editor.codeView.indent")}</span>
        <Segmented compact label={t("editor.codeView.indent")} value={settings.indent.kind} onChange={(kind) => update({ indent: { ...settings.indent, kind: kind as "space" | "tab" } })}
          options={[{ value: "space", label: t("editor.codeView.indentSpaces") }, { value: "tab", label: t("editor.codeView.indentTab") }]} />
      </div>
      <div className={ROW}>
        <span aria-hidden="true">{t("editor.codeView.indentSize")}</span>
        <Segmented compact label={t("editor.codeView.indentSize")} value={String(settings.indent.size)} onChange={(size) => update({ indent: { ...settings.indent, size: Number(size) } })}
          options={CODE_INDENT_SIZES.map((size) => ({ value: String(size), label: String(size) }))} />
      </div>
      <Switch label={t("editor.codeView.wrap")} checked={settings.wrap} onChange={(wrap) => update({ wrap })} />
      <Switch label={t("editor.codeView.showBoundaries")} checked={settings.boundaries} onChange={(boundaries) => update({ boundaries })} />
      <p className="m-0 max-w-72 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("editor.codeView.settingsNote")}</p>
    </div>
  );
}
