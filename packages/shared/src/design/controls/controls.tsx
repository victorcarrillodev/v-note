import * as S from "@radix-ui/react-switch";
import * as TG from "@radix-ui/react-toggle-group";
import { useId, useRef, useState, type ComponentPropsWithRef, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Popover } from "./Popover";
import { Tooltip } from "./Tooltip";
import { cx } from "../cx";
import { Icon } from "../Icon";
import { colorPresets } from "../tokens";

/** Casilla estándar de la aplicación: ≥ 18 px y estado marcado con ícono (forma), no solo con color. Sin `label` visible, pasa `ariaLabel`; con un `label` corto, `ariaLabel` lo explica mejor (debe contener su texto). */
export function Checkbox({ label, ariaLabel, checked, onChange, disabled = false, className }: { label?: ReactNode; ariaLabel?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; className?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx("inline-flex min-h-6 items-center gap-2 text-[length:var(--text-ui-size)] [@media(pointer:coarse)]:min-h-11", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer", className)}>
      <span className="relative inline-flex size-4.5 shrink-0 items-center justify-center [@media(pointer:coarse)]:size-6">
        <input id={id} type="checkbox" aria-label={ariaLabel} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer absolute inset-0 m-0 h-full w-full cursor-[inherit] opacity-0" />
        <span aria-hidden="true" className={cx("inline-flex h-full w-full items-center justify-center rounded-[var(--radius-base)] border transition-colors duration-[var(--motion-fast)]", checked ? "border-[var(--c-accent)] bg-[var(--c-accent)] text-[var(--c-on-accent)]" : "border-[var(--c-border-control)] bg-[var(--c-card)]")}>
          {checked && <Icon name="check" size={14} />}
        </span>
      </span>
      {label}
    </label>
  );
}

const HEX6 = /^#?([0-9a-fA-F]{6})$/;
const parseHex = (raw: string): string | null => {
  const m = HEX6.exec(raw.trim());
  return m ? `#${m[1]!.toLowerCase()}` : null;
};

/** Botón de opción estándar: círculo con punto interior (forma, no solo color); el `<input type="radio">` sigue siendo el control real. */
export function Radio({ name, checked, onChange, disabled = false, ariaLabel }: { name: string; checked: boolean; onChange: () => void; disabled?: boolean; ariaLabel?: string }) {
  return (
    <span className="relative inline-flex size-4.5 shrink-0 items-center justify-center [@media(pointer:coarse)]:size-6">
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} {...(ariaLabel ? { "aria-label": ariaLabel } : {})} className="peer absolute inset-0 m-0 h-full w-full cursor-[inherit] opacity-0" />
      <span aria-hidden="true" className={cx("inline-flex h-full w-full items-center justify-center rounded-full border transition-colors duration-[var(--motion-fast)]", checked ? "border-[var(--c-accent)]" : "border-[var(--c-border-control)] bg-[var(--c-card)]")}>
        {checked && <span className="size-2 rounded-full bg-[var(--c-accent)]" />}
      </span>
    </span>
  );
}

function ColorSwatchTrigger({ label, value, ...rest }: Omit<ComponentPropsWithRef<"button">, "aria-label" | "value"> & { label: string; value: string }) {
  const { t } = useTranslation();
  return (
    <Tooltip label={label}>
      <button
        type="button"
        {...rest}
        aria-label={t("color.open", { label })}
        aria-haspopup="dialog"
        className="peer block h-full w-full cursor-pointer rounded-full border border-[var(--c-border-control)] outline-none ring-offset-0 transition-shadow duration-[var(--motion-fast)] hover:ring-2 hover:ring-[var(--c-border-control)]"
        style={{ background: value }}
      />
    </Tooltip>
  );
}

/**
 * Selector de color estándar: una muestra redonda que abre un panel con colores predefinidos y un campo hexadecimal, con el mismo
 * estilo que el resto de menús (ya no se abre la ventana de color del sistema). El `<input type="color">` sigue en el documento,
 * oculto, como respaldo accesible y para pruebas.
 */
export function ColorInput({ label, value, onChange, className }: { label: string; value: string; onChange: (hex: string) => void; className?: string }) {
  const { t } = useTranslation();
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) { setShown(value); setText(value); }
  const parsed = parseHex(text);
  const invalid = parsed === null;
  const apply = (hex: string) => { setText(hex); onChange(hex); };
  const handleOpenChange = (o: boolean) => { setOpen(o); if (!o) setText(value); };
  return (
    <span className={cx("relative inline-block size-8 shrink-0 [@media(pointer:coarse)]:size-11", className)}>
      <input type="color" aria-label={label} aria-hidden="true" value={value} onChange={(e) => onChange(e.target.value)} tabIndex={-1} className="sr-only" />
      <Popover open={open} onOpenChange={handleOpenChange} align="start" trigger={<ColorSwatchTrigger label={label} value={value} />}>
        <div className="flex w-56 flex-col gap-2">
          <div role="group" aria-label={label} className="grid grid-cols-8 gap-1">
            {colorPresets.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={c.toLowerCase() === value.toLowerCase()} onClick={() => apply(c)} style={{ background: c }} className="size-6 rounded-full border border-[var(--c-border-control)] motion-safe:hover:scale-110 aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-[var(--c-text)] [@media(pointer:coarse)]:size-9" />
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <input
              aria-label={t("color.hex")}
              placeholder="#RRGGBB"
              value={text}
              spellCheck={false}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? errorId : undefined}
              onChange={(e) => {
                const raw = e.target.value;
                setText(raw);
                const hex = parseHex(raw);
                if (hex) onChange(hex);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && parsed) {
                  e.preventDefault();
                  handleOpenChange(false);
                }
              }}
              className={cx("h-8 w-full rounded-[var(--radius-md)] border bg-[var(--c-card)] px-2.5 font-[family-name:var(--font-mono)] text-[length:var(--text-ui-size)] outline-none transition-colors duration-[var(--motion-fast)]", invalid ? "border-[var(--c-danger)]" : "border-[var(--c-border-control)] hover:border-[var(--c-text-muted)]")}
            />
            {invalid && (
              <p id={errorId} role="alert" className="text-[length:var(--text-note-size)] text-[var(--c-danger)]">
                {t("color.invalid")}
              </p>
            )}
          </div>
        </div>
      </Popover>
    </span>
  );
}

/** Deslizador numérico (altura, opacidad, curvatura): valor entero o decimal entre `min` y `max`; teclado con flechas. Sin `label` visible, pasa `ariaLabel`. */
export function Slider({ value, onChange, min, max, step = 1, ariaLabel, className }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; ariaLabel?: string; className?: string }) {
  return <input type="range" min={min} max={max} step={step} value={value} {...(ariaLabel ? { "aria-label": ariaLabel } : {})} onChange={(e) => onChange(Number(e.target.value))} className={cx("accent-[var(--c-accent)]", className)} />;
}

export function Switch({ label, checked, onChange, disabled = false, describedBy }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; /** `id` del texto que explica el ajuste. */ describedBy?: string }) {
  const id = useId();
  return (
    <div className="inline-flex min-h-6 items-center gap-2 text-[length:var(--text-ui-size)]">
      <S.Root id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} {...(describedBy ? { "aria-describedby": describedBy } : {})} className={cx("relative h-5 w-9 rounded-full border disabled:cursor-not-allowed disabled:opacity-50", checked ? "border-[var(--c-accent)] bg-[var(--c-accent)]" : "border-[var(--c-border-control)] bg-[var(--c-raised)]")}>
        <S.Thumb className={cx("block h-3.5 w-3.5 rounded-full bg-[var(--c-card)] transition-transform duration-[var(--motion-fast)]", checked ? "translate-x-4.5" : "translate-x-0.5")} />
      </S.Root>
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

/** Control segmentado (tema, tipografía, densidad): el valor activo se marca con fondo, peso y una marca, además del color. */
export function Segmented({ label, value, onChange, options, compact }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string; disabled?: boolean }[]; compact?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  // Comportamiento de grupo de radios: las flechas mueven la selección y el foco.
  const onKeyDown = (e: KeyboardEvent) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const on = options.filter((o) => !o.disabled), i = on.findIndex((o) => o.value === value);
    const next = on[(i + dir + on.length) % on.length]!;
    onChange(next.value);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus());
  };
  return (
    <TG.Root ref={root} type="single" value={value} onValueChange={(v) => v && onChange(v)} aria-label={label} onKeyDown={onKeyDown} rovingFocus={false} className="inline-flex rounded-[var(--radius-base)] border border-[var(--c-border-control)] p-0.5">
      {options.map((o) => (
        <TG.Item key={o.value} value={o.value} disabled={o.disabled} data-value={o.value} role="radio" aria-checked={o.value === value} className={cx("inline-flex h-7 items-center gap-1 rounded-[var(--radius-xs)] text-[length:var(--text-ui-small-size)] disabled:cursor-not-allowed disabled:opacity-50", compact ? "px-2" : "px-3", o.value === value ? "bg-[var(--c-raised)] font-semibold text-[var(--c-text)]" : "text-[var(--c-text-muted)] hover:bg-[var(--c-raised)]")}>
          {o.value === value && <Icon name="check" size={14} />}
          {o.label}
        </TG.Item>
      ))}
    </TG.Root>
  );
}
