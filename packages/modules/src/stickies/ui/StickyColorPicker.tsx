import { useTranslation } from "react-i18next";
import { Icon, PlainButton, Tooltip, cx } from "@vnote/shared/design";
import { STICKY_COLORS, type StickyColor } from "../domain/types";

/** Selector de color compacto con bolitas clicables usando los tokens del tema actual. */
export function StickyColorPicker({
  value,
  onChange,
  allowAll = false,
}: {
  value: StickyColor | "";
  onChange: (color: StickyColor) => void;
  allowAll?: false;
} | {
  value: StickyColor | "";
  onChange: (color: StickyColor | "") => void;
  allowAll: true;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("stickies.actions.color")}>
      {allowAll && (
        <Tooltip label={t("stickies.filter.allColors")}>
          <PlainButton
            aria-label={t("stickies.filter.allColors")}
            aria-pressed={value === ""}
            onClick={() => (onChange as (c: StickyColor | "") => void)("")}
            className={cx(
              "flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110",
              value === ""
                ? "border-[var(--c-accent)] bg-[var(--c-raised)] text-[var(--c-accent)]"
                : "border-[var(--c-border-control)] bg-[var(--c-card)] text-[var(--c-text-muted)]",
            )}
          >
            {value === "" ? <Icon name="check" size={14} /> : <Icon name="palette" size={14} />}
          </PlainButton>
        </Tooltip>
      )}
      {STICKY_COLORS.map((c) => {
        const selected = value === c;
        const label = t(`stickies.colors.${c}`);
        return (
          <Tooltip key={c} label={label}>
            <PlainButton
              aria-label={label}
              aria-pressed={selected}
              onClick={() => {
                if (allowAll && selected) (onChange as (c: StickyColor | "") => void)("");
                else (onChange as (c: StickyColor) => void)(c);
              }}
              style={{
                backgroundColor: `var(--block-${c}-bg)`,
                borderColor: selected ? "var(--c-accent)" : `var(--block-${c}-text)`,
                color: `var(--block-${c}-text)`,
              }}
              className={cx(
                "flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110",
                selected && "ring-2 ring-[var(--c-accent)]",
              )}
            >
              {selected && <Icon name="check" size={14} />}
            </PlainButton>
          </Tooltip>
        );
      })}
    </div>
  );
}
