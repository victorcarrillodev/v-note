import { useTranslation } from "react-i18next";
import {
  AccentPicker,
  GRADIENT_ACCENTS,
  Icon,
  IconButton,
  NEUTRAL_ACCENTS,
  PASTEL_ACCENTS,
  PlainButton,
  Popover,
  Tooltip,
  VIVID_ACCENTS,
  accentSwatch,
  cx,
  loadSavedAccents,
} from "@vnote/shared/design";
import type { StickyColor, StickyColorStyle } from "../domain/types";

function colorLabel(c: StickyColor, t: (key: string) => string): string {
  const saved = loadSavedAccents().find((s) => s.value === c);
  if (saved?.name) return saved.name;
  const vIdx = VIVID_ACCENTS.indexOf(c);
  if (vIdx >= 0) return `${t("pageOptions.accent.vivid")} ${vIdx + 1}`;
  const pIdx = PASTEL_ACCENTS.indexOf(c);
  if (pIdx >= 0) return `${t("pageOptions.accent.pastel")} ${pIdx + 1}`;
  const gIdx = GRADIENT_ACCENTS.indexOf(c);
  if (gIdx >= 0) return `${t("pageOptions.accent.gradient")} ${gIdx + 1}`;
  const nIdx = NEUTRAL_ACCENTS.indexOf(c);
  if (nIdx >= 0) return `${t("pageOptions.accent.neutral")} ${nIdx + 1}`;
  return c;
}

/** Selector de color compartido para sticky notes y grupos, con soporte opcional de estilo «Lleno» / «Con panel». */
export function StickyColorPicker({
  value,
  onChange,
  colorStyle,
  onColorStyleChange,
  label,
}: {
  value: StickyColor;
  onChange: (color: StickyColor) => void;
  colorStyle?: StickyColorStyle;
  onColorStyleChange?: (style: StickyColorStyle) => void;
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <AccentPicker
      allowDefault={false}
      label={label ?? t("stickies.actions.color")}
      value={value}
      onChange={(v) => {
        if (v) onChange(v);
      }}
      {...(colorStyle !== undefined && onColorStyleChange ? { colorStyle, onColorStyleChange } : {})}
    />
  );
}

/** Botón compacto (muestra circular o ícono de paleta) que abre un popover ancho con `StickyColorPicker`. */
export function StickyColorPopover({
  value,
  onChange,
  colorStyle,
  onColorStyleChange,
  label,
  variant = "swatch",
}: {
  value: StickyColor;
  onChange: (color: StickyColor) => void;
  colorStyle?: StickyColorStyle;
  onColorStyleChange?: (style: StickyColorStyle) => void;
  label?: string;
  variant?: "swatch" | "icon";
}) {
  const { t } = useTranslation();
  const text = label ?? t("stickies.actions.color");
  const trigger =
    variant === "icon" ? (
      <IconButton icon="palette" label={text} />
    ) : (
      <PlainButton
        aria-label={text}
        style={{ background: accentSwatch(value) }}
        className="h-6 w-6 shrink-0 rounded-full border border-[var(--c-border-control)] transition-transform hover:scale-105 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
      />
    );

  return (
    <Popover wide trigger={trigger}>
      <div className="w-80 max-w-full">
        <StickyColorPicker
          value={value}
          onChange={onChange}
          label={text}
          {...(colorStyle !== undefined && onColorStyleChange ? { colorStyle, onColorStyleChange } : {})}
        />
      </div>
    </Popover>
  );
}

/** Tira compacta de filtro por color que muestra únicamente los colores en uso en el tablero actual (RF-91). */
export function StickyColorFilter({
  usedColors,
  value,
  onChange,
}: {
  usedColors: readonly StickyColor[];
  value: StickyColor | "";
  onChange: (color: StickyColor | "") => void;
}) {
  const { t } = useTranslation();
  if (usedColors.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("stickies.actions.color")}>
      <Tooltip label={t("stickies.filter.allColors")}>
        <PlainButton
          aria-label={t("stickies.filter.allColors")}
          aria-pressed={value === ""}
          onClick={() => onChange("")}
          className={cx(
            "flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9",
            value === ""
              ? "border-[var(--c-accent)] bg-[var(--c-raised)] text-[var(--c-accent)]"
              : "border-[var(--c-border-control)] bg-[var(--c-card)] text-[var(--c-text-muted)]",
          )}
        >
          {value === "" ? <Icon name="check" size={14} /> : <Icon name="palette" size={14} />}
        </PlainButton>
      </Tooltip>
      {usedColors.map((c) => {
        const selected = value === c;
        const label = colorLabel(c, t);
        return (
          <Tooltip key={c} label={label}>
            <PlainButton
              aria-label={label}
              aria-pressed={selected}
              onClick={() => onChange(selected ? "" : c)}
              style={{ background: accentSwatch(c) }}
              className={cx(
                "flex h-6 w-6 items-center justify-center rounded-full border border-[var(--c-border-control)] transition-transform hover:scale-110 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9",
                selected && "vn-selected",
              )}
            />
          </Tooltip>
        );
      })}
    </div>
  );
}
