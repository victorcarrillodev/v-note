import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, FloatingToolbar } from "@vnote/shared/design";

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
    <FloatingToolbar ref={ref} x={x} y={y} above={above ?? false} offset={0} role="menu" label={t("spell.menu.label", { word })} className="min-w-48 !gap-0 !p-1">
      {suggestions.length === 0
        ? <MenuItem disabled>{t("spell.menu.none")}</MenuItem>
        : suggestions.map((s) => <MenuItem key={s} onClick={run(() => onReplace(s))}>{s}</MenuItem>)}
      <hr className="my-1 border-0 border-t border-[var(--c-border)]" />
      <MenuItem onClick={run(onAdd)}>{t("spell.menu.add")}</MenuItem>
      <MenuItem onClick={run(onIgnore)}>{t("spell.menu.ignore")}</MenuItem>
      <MenuItem onClick={run(onIgnoreAll)}>{t("spell.menu.ignoreAll")}</MenuItem>
    </FloatingToolbar>
  );
}

const MenuItem = (p: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => <Button variant="ghost" size="sm" role="menuitem" className="!justify-start" {...p} />;
