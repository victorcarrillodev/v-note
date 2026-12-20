import { useRef, type KeyboardEvent } from "react";
import { PlainButton } from "./Button";
import { Tooltip } from "./Tooltip";

const SWATCH = "aspect-square w-full rounded-full aria-checked:outline aria-checked:outline-2 aria-checked:outline-offset-1 aria-checked:outline-[var(--c-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--c-accent)]";

/**
 * Cuadrícula de muestras de color de un solo valor (paletas 3×66): grupo de radios con flechas, nombre accesible
 * en cada muestra y la elegida marcada con contorno (no solo con color).
 */
export function SwatchGrid({ label, items, value, onChange, columns = 11 }: { label: string; items: { value: string; label: string; color: string }[]; value: string | undefined; onChange: (v: string) => void; columns?: number }) {
  const root = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = Math.max(0, items.findIndex((it) => it.value === value));
    const next = items[(i + step + items.length) % items.length]!;
    onChange(next.value);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-swatch="${CSS.escape(next.value)}"]`)?.focus());
  };
  const tabStop = items.some((it) => it.value === value) ? value : items[0]?.value;
  return (
    <div ref={root} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {items.map((it) => (
        <Tooltip key={it.value} label={it.label}>
          <PlainButton role="radio" aria-checked={value === it.value} aria-label={it.label} data-swatch={it.value} tabIndex={it.value === tabStop ? 0 : -1} onClick={() => onChange(it.value)} style={{ background: it.color }} className={SWATCH} />
        </Tooltip>
      ))}
    </div>
  );
}
