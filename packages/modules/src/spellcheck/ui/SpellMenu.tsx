import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, Chip, FloatingToolbar, type ChipTone } from "@vnote/shared/design";
import type { SpellKind } from "../application/checkText";

export interface SpellMenuProps {
  word: string; suggestions: string[]; x: number; y: number; above?: boolean; kind?: SpellKind;
  onReplace: (s: string) => void; onAdd: () => void; onMarkEnglish?: () => void; onIgnore: () => void; onIgnoreAll: () => void; onClose: () => void;
}

const KIND_TONE: Record<SpellKind, ChipTone> = {
  spelling: "error",
  doubt: "warning",
  english: "info",
  question: "info",
  joined: "warning",
  repeated: "warning",
  spacing: "info",
  capital: "info",
  grammar: "warning",
};

export function SpellMenu({ word, suggestions, x, y, above, kind, onReplace, onAdd, onMarkEnglish, onIgnore, onIgnoreAll, onClose }: SpellMenuProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const items = () => [...(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    items()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const list = items();
      if (list.length === 0) return;
      e.preventDefault();
      const idx = list.indexOf(document.activeElement as HTMLElement);
      const next = e.key === "ArrowDown"
        ? (idx < 0 ? 0 : (idx + 1) % list.length)
        : (idx <= 0 ? list.length - 1 : idx - 1);
      list[next]?.focus();
    };
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", away);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", away); };
  }, [onClose]);
  const run = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <FloatingToolbar ref={ref} x={x} y={y} above={above ?? false} offset={0} role="menu" label={t("spell.menu.label", { word })} className="min-w-48 !gap-0 !p-1">
      {kind && (
        <div className="px-2 py-1">
          <Chip tone={KIND_TONE[kind]}>{t(`spell.kind.${kind}`)}</Chip>
        </div>
      )}
      {suggestions.length === 0
        ? <MenuItem disabled>{t("spell.menu.none")}</MenuItem>
        : suggestions.map((s) => <MenuItem key={s} onClick={run(() => onReplace(s))}>{s}</MenuItem>)}
      <hr className="my-1 border-0 border-t border-[var(--c-border)]" />
      {(!kind || kind === "spelling" || kind === "doubt" || kind === "english" || kind === "joined") && <MenuItem onClick={run(onAdd)}>{t("spell.menu.add")}</MenuItem>}
      {onMarkEnglish && (!kind || kind === "spelling" || kind === "doubt" || kind === "joined") && <MenuItem onClick={run(onMarkEnglish)}>{t("spell.menu.markEnglish")}</MenuItem>}
      <MenuItem onClick={run(onIgnore)}>{t("spell.menu.ignore")}</MenuItem>
      <MenuItem onClick={run(onIgnoreAll)}>{t("spell.menu.ignoreAll")}</MenuItem>
    </FloatingToolbar>
  );
}

const MenuItem = (p: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => <Button variant="ghost" size="sm" role="menuitem" className="!justify-start" {...p} />;
