import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button, Icon, Popover, Segmented, SwatchGrid, Tabs,
  DIAGRAM_LOOKS, DIAGRAM_SCHEME_PRESETS, GRADIENT_ACCENTS, NEUTRAL_ACCENTS, PASTEL_ACCENTS, VIVID_ACCENTS, accentSwatch,
  type CustomAccent, type DiagramColorScheme, type DiagramLook,
} from "@vnote/shared/design";

const PALETTES = { vivid: VIVID_ACCENTS, pastel: PASTEL_ACCENTS, gradient: GRADIENT_ACCENTS, neutral: NEUTRAL_ACCENTS } as const;
type PaletteTab = keyof typeof PALETTES;
export type DiagramStyleValue = { look: DiagramLook; scheme: DiagramColorScheme };

/** Estilo global del diagrama (spec 017, RF-8, RF-9): aspecto, esquema de color o una de las 4×84 paletas. */
export function DiagramStyleBar({ value, onChange }: { value: DiagramStyleValue; onChange: (patch: Partial<DiagramStyleValue>) => void }) {
  const { t } = useTranslation();
  const accent = value.scheme.startsWith("accent:") ? (value.scheme.slice(7) as CustomAccent) : undefined;
  const [tab, setTab] = useState<PaletteTab>(() => (accent?.includes("~") ? "gradient" : accent && NEUTRAL_ACCENTS.includes(accent) ? "neutral" : accent && PASTEL_ACCENTS.includes(accent) ? "pastel" : "vivid"));
  const preset = (DIAGRAM_SCHEME_PRESETS as readonly string[]).includes(value.scheme) ? value.scheme : "";
  return (
    <Popover align="end" trigger={<Button variant="ghost" size="sm" data-diagram-style><Icon name="palette" />{t("diagrams.style.button")}</Button>}>
      <div className="flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-3">
        <Segmented label={t("diagrams.style.lookLabel")} value={value.look} onChange={(v) => onChange({ look: v as DiagramLook })} options={DIAGRAM_LOOKS.map((l) => ({ value: l, label: t(`diagrams.style.looks.${l}`) }))} />
        <Segmented compact label={t("diagrams.style.schemeLabel")} value={preset} onChange={(v) => onChange({ scheme: v as DiagramColorScheme })} options={DIAGRAM_SCHEME_PRESETS.map((s) => ({ value: s, label: t(`diagrams.style.schemes.${s}`) }))} />
        <div className="flex flex-col gap-2">
          <span className="text-[length:var(--text-ui-small-size)] font-medium">{t("diagrams.style.customPaletteLabel")}</span>
          <Tabs label={t("diagrams.style.customPaletteLabel")} value={tab} onChange={(v) => setTab(v as PaletteTab)} tabs={(Object.keys(PALETTES) as PaletteTab[]).map((p) => ({ value: p, label: t(`diagrams.style.tabs.${p}`) }))} />
          <SwatchGrid
            label={t(`diagrams.style.tabs.${tab}`)}
            value={accent}
            onChange={(v) => onChange({ scheme: `accent:${v as CustomAccent}` })}
            items={PALETTES[tab].map((v, i) => ({ value: v, color: accentSwatch(v), label: t("diagrams.style.swatch", { group: t(`diagrams.style.tabs.${tab}`), index: i + 1 }) }))}
          />
        </div>
      </div>
    </Popover>
  );
}
