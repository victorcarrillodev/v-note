import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useBlockNoteEditor, useComponentsContext, useEditorSelectionChange } from "@blocknote/react";
import { Button, Icon, Tooltip } from "@vnote/shared/design";

const COLORS = ["gray", "brown", "red", "orange", "yellow", "green", "blue", "purple", "pink"] as const;
const SWATCH = "!h-7 !w-7 justify-self-center !rounded-full !px-0 border border-[var(--c-border-control)] text-[length:var(--text-ui-small-size)] font-semibold hover:scale-110 aria-pressed:ring-2 aria-pressed:ring-[var(--c-accent)] aria-pressed:ring-offset-1";

/**
 * Botón de la barra de formato: color de texto y color de fondo del texto seleccionado. El panel va en un portal y no quita el foco
 * al editor (mousedown cancelado), así la selección y la barra se quedan; elegir un color lo aplica y el panel sigue abierto.
 */
export function ColorsButton() {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor();
  const Components = useComponentsContext();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const [, bump] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEditorSelectionChange(() => bump((n) => n + 1), editor);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = root.current?.getBoundingClientRect();
      if (!r) return;
      const w = panel.current?.offsetWidth ?? 280;
      setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: r.bottom + 6 });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { const n = e.target as Node; if (!root.current?.contains(n) && !panel.current?.contains(n)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc, true); };
  }, [open]);
  if (!Components || !editor.isEditable) return null;

  const styles = editor.getActiveStyles() as { textColor?: string; backgroundColor?: string };
  const set = (kind: "textColor" | "backgroundColor", color: string) => {
    if (color === "default") editor.removeStyles({ [kind]: styles[kind] ?? "default" } as never);
    else editor.addStyles({ [kind]: color } as never);
    bump((n) => n + 1);
  };
  const row = (kind: "textColor" | "backgroundColor", label: string) => (
    <div role="group" aria-label={label} className="flex flex-col gap-1">
      <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{label}</span>
      <div className="grid grid-cols-5 gap-1.5">
        <Tooltip label={t("editor.colorsMenu.none")}>
          <Button variant="ghost" className={SWATCH} aria-pressed={!styles[kind] || styles[kind] === "default"} aria-label={t("editor.colorsMenu.none")} onClick={() => set(kind, "default")}>A</Button>
        </Tooltip>
        {COLORS.map((c) => (
          <Tooltip key={c} label={t(`editor.underline.colors.${c}`)}>
            <Button variant="ghost" aria-pressed={styles[kind] === c} aria-label={t(`editor.underline.colors.${c}`)} className={SWATCH}
              style={kind === "textColor" ? { color: `var(--block-${c}-text)` } : { background: `var(--block-${c}-bg)` }} onClick={() => set(kind, c)}>{kind === "textColor" ? "A" : ""}</Button>
          </Tooltip>
        ))}
      </div>
    </div>
  );
  return (
    <span ref={root} className="inline-flex items-center">
      <Components.FormattingToolbar.Button className="bn-button vn-tool-colors" label={t("editor.colorsMenu.button")} mainTooltip={t("editor.colorsMenu.button")} icon={<Icon name="palette" size={16} />} isSelected={open || !!styles.textColor || !!styles.backgroundColor} onClick={() => setOpen((o) => !o)} />
      {open && createPortal(
        <div ref={panel} role="group" aria-label={t("editor.colorsMenu.button")} onMouseDown={(e) => e.preventDefault()}
          style={{ position: "fixed", left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? "visible" : "hidden" }}
          className="z-[calc(var(--z-menu)+1)] flex w-64 flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 text-[var(--c-text)] shadow-[var(--elevation-3)]">
          {row("textColor", t("editor.colorsMenu.text"))}
          {row("backgroundColor", t("editor.colorsMenu.background"))}
        </div>, document.body)}
    </span>
  );
}
