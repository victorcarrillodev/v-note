import * as T from "@radix-ui/react-tabs";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cx } from "../cx";
import { Icon } from "../Icon";
import type { IconName } from "../iconMap";

/** Pestañas (vistas de una base): flechas para moverse; subrayado de acento y peso mayor en la activa; desvanecimiento si no caben. `changed` marca con un punto lo que tiene cambios (el texto lo lee el lector de pantalla) y `onEdit` pide renombrar con doble clic o F2. */
export function Tabs({ label, value, onChange, tabs, onEdit }: { label: string; value: string; onChange: (v: string) => void; tabs: { value: string; label: string; icon?: IconName; changed?: string }[]; onEdit?: (v: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    // Solo si queda algo a la derecha: al llegar al final, el desvanecimiento taparía la última.
    const check = () => setOverflow(el.scrollWidth - el.scrollLeft > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener("scroll", check); };
  }, [tabs.length]);
  // La activa queda a la vista si no caben todas. A mano: `scrollIntoView` movería también la página.
  useEffect(() => {
    const el = list.current, tab = el?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!el || !tab) return;
    if (tab.offsetLeft < el.scrollLeft || tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = tab.offsetLeft - 32; // 32 px: el desvanecimiento
  }, [value, tabs.length]);
  return (
    <T.Root value={value} onValueChange={onChange}>
      <div className="relative" {...(overflow ? { "data-overflow": "" } : {})}>
        <T.List ref={list} aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-[var(--c-border)]">
          {tabs.map((t) => (
            <T.Trigger key={t.value} value={t.value} aria-controls={undefined} {...(onEdit ? { "aria-keyshortcuts": "F2", onDoubleClick: () => onEdit(t.value), onKeyDown: (e: KeyboardEvent) => { if (e.key === "F2") { e.preventDefault(); onEdit(t.value); } } } : {})} className={cx("-mb-px h-8 shrink-0 border-b-2 px-3 text-[length:var(--text-ui-size)]", t.value === value ? "border-[var(--c-accent)] font-semibold text-[var(--c-text)]" : "border-transparent text-[var(--c-text-muted)] hover:text-[var(--c-text)]")}>
              <span className="inline-flex items-center gap-1.5">{t.icon && <Icon name={t.icon} size={16} />}{t.label}{t.changed && <>{" "}<span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--c-accent)]" /><span className="sr-only">{t.changed}</span></>}</span>
            </T.Trigger>
          ))}
        </T.List>
        {overflow && <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-full w-8 bg-gradient-to-l from-[var(--c-canvas)] to-transparent" />}
      </div>
    </T.Root>
  );
}
