// Barra flotante de una fila de columnas (spec 018 §5): proporción, partes iguales, agregar, ancho exacto, mover y quitar.
import { useEffect, useId, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type Ref, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { COLUMN_RATIOS, MAX_COLUMNS, MIN_COLUMNS, MIN_COLUMN_WIDTH, maxColumnWidth, ratioLabel, setColumnWidth } from "@vnote/modules/content";
import { ChoiceMenu, cx, FloatingToolbar, IconButton, Input, Menu, Segmented } from "@vnote/shared/design";
import { addColumn, moveColumn, removeColumn } from "./columnActions";
import type { LooseEditor } from "./looseEditor";

const TOOL = "!h-7 !w-7";
/** Apiladas (menos de 640 px) los anchos no se ven: sus controles tampoco. */
const WIDE = "max-sm:hidden";

type Props = Omit<HTMLAttributes<HTMLDivElement>, "role" | "aria-label" | "children"> & {
  ref: RefObject<HTMLDivElement | null>; row: RefObject<HTMLDivElement | null>; ratioId: string;
  editor: LooseEditor; rowId: string; widths: readonly number[];
  /** Columna sobre la que actúan el ancho y el menú. */
  index: number;
  onSave: (widths: number[]) => void; onPick: (index: number) => void; onAnnounce: (message: string) => void;
  focusFirst: () => void;
  /** La fila salió de la vista. */
  onLost: () => void;
  onKey: (e: KeyboardEvent) => void;
  /** Lo último usado en la barra fue el teclado. */
  keyboard: RefObject<boolean>;
};

export function ColumnBar({ ref, row, ratioId, editor, rowId, widths, index, onSave, onPick, onAnnounce, focusFirst, onLost, onKey, keyboard, ...rest }: Props) {
  const { t } = useTranslation();
  const [at, setAt] = useState({ x: 0, y: 0 });
  const [draft, setDraft] = useState<string | null>(null), [invalid, setInvalid] = useState(false);
  const errorId = useId(), count = widths.length, n = index + 1;
  const label = ratioLabel(widths), ratios = COLUMN_RATIOS[count] ?? [], equal = ratioLabel(widths.map(() => 100 / count));
  const options = ratios.map(ratioLabel);

  useLayoutEffect(() => {
    const place = () => {
      const r = row.current!.getBoundingClientRect(), { offsetWidth, offsetHeight } = ref.current!, top = row.current!.closest("#contenido")?.getBoundingClientRect().top ?? 0;
      if (r.bottom < top || r.top > window.innerHeight) return onLost();
      const x = Math.max(8, r.right - offsetWidth), y = Math.max(r.top, top + offsetHeight + 8);
      setAt((p) => (p.x === x && p.y === y ? p : { x, y }));
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  });

  /** Una acción descarta el aviso anterior. Con el teclado, el foco no se pierde aunque el botón se desactive; con el ratón, vuelve al texto. */
  const run = (action: () => void, message: string) => {
    const at = document.activeElement, inBar = !!ref.current?.contains(at), inMenu = !!at?.closest("[data-pop]");
    setDraft(null); setInvalid(false);
    action();
    onAnnounce(message);
    // Con espera: un menú abierto no suelta el foco hasta cerrarse.
    if (keyboard.current ? inBar : inBar || inMenu) setTimeout(() => (keyboard.current ? focusFirst() : editor.focus()), 0);
  };
  // El menú de proporciones no devuelve el foco al cerrarse.
  const backToRatio = () => { if (keyboard.current) setTimeout(() => document.getElementById(ratioId)?.focus(), 0); };
  // Esc cierra ese menú en `document`: aquí se atiende antes, en `window`, porque después ya no se sabría que estaba abierto.
  useEffect(() => {
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape" && document.getElementById(ratioId)?.getAttribute("aria-expanded") === "true") { keyboard.current = true; backToRatio(); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  });

  const commit = (): void => {
    if (draft === null) return;
    const value = draft.trim() === "" ? NaN : Number(draft.trim().replace(",", ".")), next = setColumnWidth(widths, index, value);
    setInvalid(!next);
    if (next && value !== Math.round(widths[index]!)) onSave(next); // 33 no reemplaza a 33⅓
    if (next) setDraft(null);
  };
  const move = (to: number) => run(() => moveColumn(editor, rowId, index, to), t("columns.status.moved", { n: to + 1 }));

  return createPortal(
    <FloatingToolbar {...rest} ref={ref as Ref<HTMLDivElement>} x={at.x} y={at.y} above offset={0} label={t("columns.toolbar")} className="!max-w-none !gap-1 !p-1"
      onKeyDown={(e) => { if (e.currentTarget.contains(e.target as Node)) onKey(e); }}>
      <div className="flex flex-wrap items-center gap-1">
        <ChoiceMenu id={ratioId} label={t("columns.ratio")} size="sm" className={cx("!h-7", WIDE)} value={label}
          options={(options.includes(label) ? options : [label, ...options]).map((o) => ({ value: o, label: o }))}
          onChange={(v) => { const next = ratios[options.indexOf(v)]; if (next) run(() => onSave([...next]), t("columns.status.ratio", { ratio: v })); backToRatio(); }} />
        <IconButton icon="restore" label={t("columns.reset")} className={cx(TOOL, WIDE)} disabled={label === equal} onClick={() => run(() => onSave(widths.map(() => 100 / count)), t("columns.status.reset"))} />
        <IconButton icon="create" label={t(count < MAX_COLUMNS ? "columns.add" : "columns.addMax")} className={TOOL} disabled={count >= MAX_COLUMNS}
          onClick={() => { run(() => addColumn(editor, rowId), t("columns.status.added", { n: count + 1 })); if (!keyboard.current) editor.focus(); }} />
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-[var(--c-border)]" />
        <Segmented compact label={t("columns.column")} value={String(n)} options={widths.map((_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
          onChange={(v) => { commit(); setDraft(null); setInvalid(false); onPick(Number(v) - 1); }} />
        <Input inputMode="numeric" className={cx("!h-7 !w-12 text-right", WIDE, invalid && "ring-1 ring-[var(--c-danger)]")} aria-label={t("columns.width", { n })}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} value={draft ?? String(Math.round(widths[index]!))}
          onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); setInvalid(false); }} onBlur={() => { commit(); setDraft(null); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commit(); }
            else if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); setInvalid(false); }
          }} />
        <span aria-hidden="true" className={cx("text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]", WIDE)}>%</span>
        <Menu label={t("columns.more", { n })} triggerClassName={TOOL} items={[
          { label: t("columns.moveLeft"), disabled: index === 0, onSelect: () => move(index - 1) },
          { label: t("columns.moveRight"), disabled: index === count - 1, onSelect: () => move(index + 1) },
          "separator",
          { label: t("columns.remove"), danger: true, disabled: count <= MIN_COLUMNS, ...(count <= MIN_COLUMNS ? { hint: t("columns.removeMin") } : {}), onSelect: () => run(() => removeColumn(editor, rowId, index), t("columns.status.removed", { n })) },
        ]} />
      </div>
      {invalid && <p id={errorId} role="alert" className="px-1 text-[length:var(--text-note-size)] text-[var(--c-danger)]">{t("columns.widthError", { min: MIN_COLUMN_WIDTH, max: maxColumnWidth(count) })}</p>}
    </FloatingToolbar>,
    document.body,
  );
}
