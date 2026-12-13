import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

export interface SpellMenuProps {
  word: string; suggestions: string[]; x: number; y: number; above?: boolean;
  onReplace: (s: string) => void; onAdd: () => void; onIgnore: () => void; onIgnoreAll: () => void; onClose: () => void;
}

export function SpellMenu({ word, suggestions, x, y, above, onReplace, onAdd, onIgnore, onIgnoreAll, onClose }: SpellMenuProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", away);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", away); };
  }, [onClose]);
  const run = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <div ref={ref} role="menu" aria-label={t("spell.menu.label", { word })} className="vn-spell-menu" style={{ position: "fixed", left: `${x}px`, top: `${y}px`, ...(above ? { transform: "translateY(calc(-100% - 4px))" } : {}) }}>
      {suggestions.length === 0
        ? <button role="menuitem" disabled>{t("spell.menu.none")}</button>
        : suggestions.map((s) => <button key={s} role="menuitem" onClick={run(() => onReplace(s))}>{s}</button>)}
      <hr />
      <button role="menuitem" onClick={run(onAdd)}>{t("spell.menu.add")}</button>
      <button role="menuitem" onClick={run(onIgnore)}>{t("spell.menu.ignore")}</button>
      <button role="menuitem" onClick={run(onIgnoreAll)}>{t("spell.menu.ignoreAll")}</button>
    </div>
  );
}
