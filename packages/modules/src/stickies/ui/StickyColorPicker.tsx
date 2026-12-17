import { useTranslation } from "react-i18next";
import { Button } from "@vnote/shared/design";
import { STICKY_COLORS, type StickyColor } from "../domain/types";

/** Selector de color de post-it usando los tokens del tema actual. */
export function StickyColorPicker({ value, onChange }: { value: StickyColor; onChange: (color: StickyColor) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={t("stickies.actions.color")}>
      {STICKY_COLORS.map((c) => (
        <Button key={c} size="sm" variant={value === c ? "primary" : "secondary"} aria-label={t(`stickies.colors.${c}`)} onClick={() => onChange(c)}>
          <span
            aria-hidden="true"
            style={{ backgroundColor: `var(--block-${c}-bg)`, borderColor: `var(--block-${c}-text)` }}
            className="inline-block h-3 w-3 rounded-full border"
          />
          {t(`stickies.colors.${c}`)}
        </Button>
      ))}
    </div>
  );
}
