import { useState } from "react";
import { useTranslation } from "react-i18next";
import { loadLinkSettings, saveLinkSettings, type PrefsLike } from "../application/linkPrefs";

/** Sección de Ajustes de ligas: interruptor de la vista previa (apagado por defecto). */
export function WeblinksSettings({ preferences }: { preferences: PrefsLike }) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(() => loadLinkSettings(preferences));
  const toggle = () => { const s = { fetchPreview: !settings.fetchPreview }; saveLinkSettings(preferences, s); setSettings(s); };
  return (
    <section aria-label={t("weblinks.settings.title")}>
      <h3>{t("weblinks.settings.title")}</h3>
      <label>
        <input type="checkbox" role="switch" checked={settings.fetchPreview} onChange={toggle} aria-describedby="weblinks-hint" />
        {t("weblinks.settings.fetchPreview")}
      </label>
      <p id="weblinks-hint">{t("weblinks.settings.hint")}</p>
    </section>
  );
}
