import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  ACCENT_COLUMNS,
  GRADIENT_ACCENTS,
  MAX_SAVED_ACCENTS,
  NEUTRAL_ACCENTS,
  PASTEL_ACCENTS,
  VIVID_ACCENTS,
  accentStops,
  accentSwatch,
  parseCustomAccent,
  type CustomAccent,
  type StickyColorStyle,
} from "../accents";
import { cx } from "../cx";
import {
  SAVED_ACCENTS_EVENT,
  addSavedAccent,
  loadSavedAccents,
  removeSavedAccent,
  updateSavedAccent,
  type SavedAccent,
} from "../savedAccents";
import { Button, PlainButton } from "./Button";
import { IconButton } from "./IconButton";
import { InlineAlert } from "./InlineAlert";
import { Tooltip } from "./Tooltip";
import { Checkbox, ColorInput, Segmented } from "./controls";
import { Input } from "./fields";

type Accent = CustomAccent | string | undefined;
type Tab = "vivid" | "pastel" | "gradient" | "neutral" | "mine";
const TABS: Tab[] = ["vivid", "pastel", "gradient", "neutral", "mine"];

const GRID_SWATCH =
  "aspect-square w-full rounded-full border border-[var(--c-border-control)] aria-checked:outline aria-checked:outline-2 aria-checked:outline-offset-1 aria-checked:outline-[var(--c-text)] [@media(pointer:coarse)]:min-h-9";
const SWATCH =
  "h-7 w-7 rounded-full border border-[var(--c-border-control)] aria-checked:outline aria-checked:outline-2 aria-checked:outline-offset-2 aria-checked:outline-[var(--c-text)] [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9";

export interface AccentPickerProps {
  value: Accent;
  onChange: (v: CustomAccent | undefined) => void;
  label?: string;
  allowDefault?: boolean;
  colorStyle?: StickyColorStyle;
  onColorStyleChange?: (s: StickyColorStyle) => void;
}

/**
 * Selector de color de acento compartido: «Predeterminado» opcional, cuatro paletas de 84 (vivos, pastel, degradados y grises/blancos/negros),
 * colores propios guardados con nombre y edición no destructiva, y selector opcional de estilo «Lleno» / «Con panel».
 */
export function AccentPicker({
  value,
  onChange,
  label,
  allowDefault = true,
  colorStyle,
  onColorStyleChange,
}: AccentPickerProps) {
  const { t } = useTranslation();
  const title = label ?? t("pageOptions.page.accent");
  const [tab, setTab] = useState<Tab>(() =>
    value?.includes("~")
      ? "gradient"
      : value && NEUTRAL_ACCENTS.includes(value as CustomAccent)
        ? "neutral"
        : value && PASTEL_ACCENTS.includes(value as CustomAccent)
          ? "pastel"
          : "vivid",
  );
  const [saved, setSaved] = useState<SavedAccent[]>(() => loadSavedAccents());
  const [name, setName] = useState("");
  const [gradient, setGradient] = useState(false);
  const [c1, setC1] = useState<string>(VIVID_ACCENTS[22]!);
  const [c2, setC2] = useState<string>(VIVID_ACCENTS[28]!);
  const [editingValue, setEditingValue] = useState<CustomAccent | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setSaved(loadSavedAccents());
    window.addEventListener(SAVED_ACCENTS_EVENT, sync);
    return () => window.removeEventListener(SAVED_ACCENTS_EVENT, sync);
  }, []);

  const draft = parseCustomAccent(gradient ? `${c1}~${c2}` : c1) ?? VIVID_ACCENTS[22]!;
  const selectedMine = saved.find((s) => s.value === value);
  const atLimit = saved.length >= MAX_SAVED_ACCENTS;

  const activeItems: readonly { value: CustomAccent; label: string }[] =
    tab === "vivid"
      ? VIVID_ACCENTS.map((v, i) => ({ value: v, label: `${t("pageOptions.accent.vivid")} ${i + 1}` }))
      : tab === "pastel"
        ? PASTEL_ACCENTS.map((v, i) => ({ value: v, label: `${t("pageOptions.accent.pastel")} ${i + 1}` }))
        : tab === "gradient"
          ? GRADIENT_ACCENTS.map((v, i) => ({ value: v, label: `${t("pageOptions.accent.gradient")} ${i + 1}` }))
          : tab === "neutral"
            ? NEUTRAL_ACCENTS.map((v, i) => ({ value: v, label: `${t("pageOptions.accent.neutral")} ${i + 1}` }))
            : saved.map((entry, i) => ({
              value: entry.value,
              label: entry.name || `${t("pageOptions.accent.mine")} ${i + 1}`,
            }));

  const tabStop = activeItems.some((it) => it.value === value) ? value : activeItems[0]?.value;

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (activeItems.length === 0) return;
    const stepMap =
      tab === "mine"
        ? { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }
        : { ArrowRight: 1, ArrowLeft: -1, ArrowDown: ACCENT_COLUMNS, ArrowUp: -ACCENT_COLUMNS };
    const step = stepMap[e.key as keyof typeof stepMap];
    if (!step) return;
    e.preventDefault();
    const idx = Math.max(0, activeItems.findIndex((it) => it.value === value));
    const next = activeItems[(idx + step + activeItems.length) % activeItems.length]!;
    onChange(next.value);
    requestAnimationFrame(() =>
      groupRef.current?.querySelector<HTMLElement>(`[data-accent="${CSS.escape(next.value)}"]`)?.focus(),
    );
  };

  const startEdit = (entry: SavedAccent) => {
    const [a, b] = accentStops(entry.value);
    setEditingValue(entry.value);
    setName(entry.name ?? "");
    setC1(a);
    if (b) {
      setGradient(true);
      setC2(b);
    } else {
      setGradient(false);
    }
  };

  const cancelEdit = () => {
    setEditingValue(null);
    setName("");
  };

  const commitCreator = () => {
    if (editingValue) {
      setSaved(updateSavedAccent(editingValue, draft, name));
      setEditingValue(null);
      setName("");
      return;
    }
    if (atLimit && !saved.some((s) => s.value === draft)) return;
    setSaved(addSavedAccent(draft, name));
    setName("");
    onChange(draft);
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[length:var(--text-ui-small-size)] font-medium">{title}</span>
      {colorStyle !== undefined && onColorStyleChange && (
        <Segmented
          compact
          label={t("stickies.style.label")}
          value={colorStyle}
          onChange={(v) => onColorStyleChange(v as StickyColorStyle)}
          options={[
            { value: "fill", label: t("stickies.style.fill") },
            { value: "panel", label: t("stickies.style.panel") },
          ]}
        />
      )}
      {allowDefault && (
        <PlainButton
          role="radio"
          aria-checked={value === undefined}
          onClick={() => onChange(undefined)}
          className="h-8 self-start rounded-[var(--radius-md)] border border-[var(--c-border-control)] px-2 text-[length:var(--text-ui-small-size)] aria-checked:border-[var(--c-accent)] aria-checked:font-semibold [@media(pointer:coarse)]:h-11"
        >
          {t("pageOptions.default")}
        </PlainButton>
      )}
      <div role="tablist" aria-label={title} className="flex flex-wrap gap-1">
        {TABS.map((id) => (
          <PlainButton
            key={id}
            role="tab"
            aria-selected={tab === id}
            data-accent-tab={id}
            onClick={() => setTab(id)}
            className={cx(
              "h-7 rounded-full px-2.5 text-[length:var(--text-ui-small-size)] hover:bg-[var(--c-raised)] [@media(pointer:coarse)]:h-9",
              tab === id && "bg-[var(--c-raised)] font-semibold",
            )}
          >
            {t(`pageOptions.accent.tabs.${id}`)}
          </PlainButton>
        ))}
      </div>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-label={t(`pageOptions.accent.tabs.${tab}`)}
        onKeyDown={onGridKeyDown}
        className={tab === "mine" ? "flex flex-wrap gap-1.5" : "grid gap-1.5"}
        style={tab === "mine" ? undefined : { gridTemplateColumns: `repeat(${ACCENT_COLUMNS}, minmax(0, 1fr))` }}
      >
        {activeItems.map((it) => (
          <Tooltip key={it.value} label={it.label}>
            <PlainButton
              role="radio"
              aria-checked={value === it.value}
              aria-label={it.label}
              data-accent={it.value}
              tabIndex={it.value === tabStop ? 0 : -1}
              onClick={() => onChange(it.value)}
              style={{ background: accentSwatch(it.value) }}
              className={tab === "mine" ? SWATCH : GRID_SWATCH}
            />
          </Tooltip>
        ))}
      </div>
      {tab === "mine" && (
        <div className="flex flex-col gap-2" data-accent-creator>
          {saved.length === 0 && (
            <p className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
              {t("pageOptions.accent.noneSaved")}
            </p>
          )}
          {selectedMine && (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] px-2.5 py-1.5">
              <span className="truncate text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">
                {selectedMine.name || t("pageOptions.accent.mine")}
              </span>
              <div className="flex items-center gap-1">
                <IconButton
                  icon="edit"
                  label={t("pageOptions.accent.edit")}
                  onClick={() => startEdit(selectedMine)}
                />
                <IconButton
                  icon="delete"
                  label={t("pageOptions.accent.remove")}
                  onClick={() => {
                    setSaved(removeSavedAccent(selectedMine.value));
                    if (editingValue === selectedMine.value) cancelEdit();
                  }}
                />
              </div>
            </div>
          )}
          <Input
            aria-label={t("pageOptions.accent.name")}
            placeholder={t("pageOptions.accent.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <ColorInput label={t("pageOptions.accent.color1")} value={c1} onChange={setC1} />
            {gradient && <ColorInput label={t("pageOptions.accent.color2")} value={c2} onChange={setC2} />}
            <Checkbox label={t("pageOptions.accent.gradientOn")} checked={gradient} onChange={setGradient} />
            <span
              aria-hidden="true"
              data-accent-preview
              style={{ background: accentSwatch(draft) }}
              className="h-7 w-12 rounded-full border border-[var(--c-border-control)]"
            />
          </div>
          {atLimit && !editingValue && !saved.some((s) => s.value === draft) && (
            <InlineAlert tone="warning">{t("pageOptions.accent.maxReached", { max: MAX_SAVED_ACCENTS })}</InlineAlert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={!editingValue && atLimit && !saved.some((s) => s.value === draft)}
              onClick={commitCreator}
            >
              {editingValue ? t("pageOptions.accent.saveChanges") : t("pageOptions.accent.save")}
            </Button>
            {editingValue && (
              <Button size="sm" variant="ghost" onClick={cancelEdit}>
                {t("pageOptions.accent.cancelEdit")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
