import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button, FloatingToolbar, Tooltip } from "@vnote/shared/design";
import { LINK_FORMS, type LinkForm } from "@vnote/modules/weblinks";
import { canEmbed } from "./linkOps";

export interface PasteMenuState { from: number; to: number; url: string; x: number; y: number }

/** «Pegar como…» tras pegar una URL sola (RF-1): texto, mención, tarjeta o embed. Esc o seguir escribiendo lo cierra; ↓ lleva el foco al menú. */
export function PasteAsMenu({ state, onPick, onClose }: { state: PasteMenuState; onPick: (form: LinkForm) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ref.current?.contains(e.target as Node)) { if (e.key === "Escape") onClose(); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus(); return; }
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      onClose();
    };
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown, true);
    return () => { document.removeEventListener("keydown", onKey, true); document.removeEventListener("mousedown", onDown, true); };
  }, [onClose]);
  return (
    <FloatingToolbar ref={ref} x={state.x} y={state.y} role="menu" label={t("weblinks.pasteAs")} data-paste-as className="!flex-row !items-center !gap-1 !p-1">
      <span className="px-1 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("weblinks.pasteAs")}</span>
      {LINK_FORMS.map((f) => {
        const btn = <Button size="sm" variant="ghost" role="menuitem" disabled={f === "embed" && !canEmbed(state.url)} onClick={() => onPick(f)}>{t(`weblinks.forms.${f}`)}</Button>;
        return f === "text" ? <Tooltip key={f} label={t("weblinks.textHint")}>{btn}</Tooltip> : <span key={f}>{btn}</span>;
      })}
    </FloatingToolbar>
  );
}
