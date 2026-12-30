// Fila de columnas (spec 018 §5): anchos, tiradores y barra flotante. Diseño: docs/specs/018-v-note-fixtures/design-columnas.md.
import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEventHandler, type PointerEvent as ReactPointerEvent, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { useEditorState } from "@blocknote/react";
import { NodeSelection, type Selection } from "prosemirror-state";
import { columnWidths, MIN_COLUMN_WIDTH, ratioLabel, resizeColumns } from "@vnote/modules/content";
import { Chip, Icon } from "@vnote/shared/design";
import { ColumnBar } from "./ColumnBar";
import { saveWidths } from "./columnActions";
import type { LooseEditor } from "./looseEditor";
import { THRESHOLD_PX } from "./usePointerBlockDrag";

/** Con `focus`, la fila `id` abre su barra y la enfoca; en cualquier caso, las demás cierran la suya: solo se ve una. */
export const COLUMNS_OPEN_EVENT = "vnote:columns-open";
type OpenDetail = { id: string; focus?: boolean };

const SNAP_PX = 8;
/** `--motion-slow`: espera antes de mostrar u ocultar la barra. */
const DELAY_MS = 220;
const FILES = new Set(["image", "video", "audio", "file"]);
const STOPS = ':is(button, input):not(:disabled, [role="radio"][aria-checked="false"])';

/** Columna de la fila donde está el cursor de texto. */
function cursorColumn({ $from }: Selection, rowId: string): string | null {
  for (let d = $from.depth; d > 1; d--) if ($from.node(d - 1).attrs.id === rowId) return $from.node(d).attrs.id as string;
  return null;
}

/** Entre dos columnas. El teclado y el ratón se atienden en el propio elemento: más arriba ya los habría tomado el editor. */
function Handle({ onKey, ...rest }: { onKey: (e: KeyboardEvent) => void; onBlur: FocusEventHandler } & React.ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, c = new AbortController();
    el.addEventListener("keydown", onKey, { signal: c.signal });
    el.addEventListener("mousedown", (e) => e.preventDefault(), { signal: c.signal }); // arrastrar no se lleva el cursor del texto
    return () => c.abort();
  });
  return <div ref={ref} role="separator" tabIndex={0} aria-orientation="vertical" contentEditable={false} {...rest} />;
}

type Column = { id: string; props: { width?: number } };
export function ColumnRow({ block, editor, slotRef }: { block: { id: string; children: Column[] }; editor: LooseEditor; slotRef: Ref<HTMLDivElement> }) {
  const { t } = useTranslation();
  const row = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);
  const editable = editor.isEditable as boolean;
  const saved = columnWidths(block.children.map((c) => c.props.width));
  const [preview, setPreview] = useState<{ widths: number[]; snapped: boolean; handle: number } | null>(null);
  const live = preview?.widths.length === saved.length ? preview : null, widths = live?.widths ?? saved;
  const [open, setOpen] = useState(false), [focusing, setFocusing] = useState(false), [marked, setMarked] = useState(false), [message, setMessage] = useState("");
  const ratioId = useId();

  const cursor = useEditorState({ editor, selector: ({ editor: e }) => cursorColumn((e as LooseEditor).prosemirrorState.selection, block.id) });
  // Con texto o un archivo seleccionado manda la barra de formato, que sale en el mismo sitio.
  const formatting = useEditorState({ editor, selector: ({ editor: e }) => { const s = (e as LooseEditor).prosemirrorState.selection as Selection; return s instanceof NodeSelection ? FILES.has(s.node.type.name) || FILES.has(s.node.firstChild?.type.name ?? "") : !s.empty; } });
  const [picked, setPicked] = useState(cursor);
  useEffect(() => setPicked(cursor), [cursor]);
  const index = Math.max(0, block.children.findIndex((c) => c.id === picked));
  const shown = editable && open && !formatting && !live;

  // ── Cuándo se ve la barra ──
  const hover = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | 0>(0);
  const stopTimer = () => { clearTimeout(timer.current); timer.current = 0; };
  const show = (focus = false) => {
    stopTimer();
    setOpen(true);
    window.dispatchEvent(new CustomEvent<OpenDetail>(COLUMNS_OPEN_EVENT, { detail: { id: block.id } }));
    if (focus) { keyboard.current = true; setFocusing(true); }
  };
  const hide = () => {
    stopTimer();
    hover.current = false;
    if (bar.current?.contains(document.activeElement)) editor.focus(); // también guarda el ancho a medio escribir
    setOpen(false); setMarked(false);
  };
  /** Lo último usado en la barra fue el teclado: un botón que se quedó con el foco tras un clic no la retiene. */
  const keyboard = useRef(false);
  const focused = () => { const at = document.activeElement; return !!bar.current?.contains(at) && (keyboard.current || at instanceof HTMLInputElement); };
  const inside = (at: Element) => row.current!.contains(at) || !!bar.current?.contains(at) || !!at.closest("[data-pop]");
  /** El foco, un menú o un aviso de error dentro la retienen. */
  const busy = () => focused() || !!bar.current?.querySelector('[aria-expanded="true"], [role="alert"]') || !!row.current?.querySelector('[role="separator"]:focus');
  const settle = () => {
    stopTimer();
    timer.current = setTimeout(() => {
      timer.current = 0;
      if (!hover.current) { if (!busy()) hide(); } else if (!document.querySelector(".bn-suggestion-menu")) show();
    }, DELAY_MS);
  };
  const enter = () => { hover.current = true; settle(); };
  const leave = (e: { pointerType: string }) => { if (e.pointerType !== "touch") { hover.current = false; settle(); } }; // un toque «sale» al levantar el dedo
  useEffect(() => {
    if (!editable) return;
    const el = row.current!, c = new AbortController(), on = { signal: c.signal }, first = { signal: c.signal, capture: true };
    el.addEventListener("pointermove", (e) => { if (!e.buttons && !(hover.current && (open || timer.current))) enter(); }, on);
    el.addEventListener("pointerleave", leave, on);
    el.addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest('[role="separator"]')) { hover.current = true; show(); } }, on);
    window.addEventListener(COLUMNS_OPEN_EVENT, (e) => {
      const d = (e as CustomEvent<OpenDetail>).detail;
      if (d.id !== block.id) { if (open) hide(); } else if (d.focus) show(true);
    }, on);
    if (open) {
      document.addEventListener("pointerdown", (e) => { if (!inside(e.target as Element)) hide(); }, first);
      // Un menú que se cierra bajo el puntero no avisa de que salió.
      document.addEventListener("pointermove", (e) => { if (hover.current && !inside(e.target as Element)) leave(e); }, first);
      document.addEventListener("keydown", (e) => { if (e.target === editor.prosemirrorView?.dom && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) hide(); }, first);
    }
    return () => c.abort();
  });
  useEffect(() => stopTimer, []);

  // Se enfoca cuando la barra ya está dibujada.
  useEffect(() => { if (focusing && shown) { setFocusing(false); stops()[0]?.focus(); } }, [focusing, shown]);

  // ── Teclado de la barra y los tiradores ──
  const stops =() => [...(bar.current?.querySelectorAll<HTMLElement>(STOPS) ?? []), ...(row.current?.querySelectorAll<HTMLElement>(':scope > [role="separator"]') ?? [])].filter((e) => e.checkVisibility?.() !== false);
  /** Tab recorre barra y tiradores y vuelve al texto; Esc cierra; Deshacer y Rehacer siguen siendo los del texto. */
  const onKey = (e: Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "target" | "preventDefault" | "stopPropagation"> & { altKey?: boolean; getModifierState?: (k: "AltGraph") => boolean }) => {
    e.stopPropagation();
    keyboard.current = true;
    const key = e.key.toLowerCase(), field = e.target instanceof HTMLInputElement;
    if (e.key === "Tab") {
      const all = stops(), next = all[all.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? -1 : 1)];
      e.preventDefault();
      if (next) next.focus(); else editor.focus();
    } else if (e.key === "Escape") { e.preventDefault(); hide(); editor.focus(); }
    else if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.getModifierState?.("AltGraph") && !field && (key === "z" || key === "y")) { e.preventDefault(); if (key === "y" || e.shiftKey) editor.redo(); else editor.undo(); }
  };
  const onHandleKey = (i: number) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1, left = { ArrowLeft: saved[i]! - step, ArrowRight: saved[i]! + step, Home: 0, End: 100 }[e.key];
    if (left === undefined || e.ctrlKey || e.metaKey || e.altKey) return onKey(e);
    e.preventDefault();
    e.stopPropagation();
    save(resizeColumns(saved, i, left).widths);
  };

  // ── Arrastre: solo cambia la vista; al soltar se guarda una vez ──
  const drag = useRef<{ i: number; x: number; start: number[]; px: number; last: { widths: number[]; snapped: boolean } | null } | null>(null);
  const save = (next: number[]) => { if (next.some((w, i) => Math.abs(w - saved[i]!) > 0.001)) saveWidths(editor, block.id, next); };
  const cancel = () => { drag.current = null; setPreview(null); };
  const down = (i: number) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* algunos WebViews rechazan captura sintética */ }
    const gaps = (saved.length - 1) * e.currentTarget.getBoundingClientRect().width;
    drag.current = { i, x: e.clientX, start: saved, px: (row.current!.getBoundingClientRect().width - gaps) / 100, last: null };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current, dx = e.clientX - (d?.x ?? 0);
    if (!d || (!d.last && Math.abs(dx) < THRESHOLD_PX)) return;
    d.last = resizeColumns(d.start, d.i, d.start[d.i]! + dx / d.px, e.shiftKey ? 0 : SNAP_PX / d.px);
    setPreview({ ...d.last, handle: d.i });
  };
  const up = () => { if (drag.current?.last) save(drag.current.last.widths); cancel(); };
  const dragging = live !== null;
  useEffect(() => {
    if (!dragging) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); } };
    document.addEventListener("keydown", esc, true);
    return () => document.removeEventListener("keydown", esc, true);
  }, [dragging]);

  const before = (i: number) => widths.slice(0, i + 1).reduce((a, b) => a + b, 0) / 100;
  return (
    <div ref={row} className="vn-column-row" style={Object.fromEntries(widths.map((w, i) => [`--vn-w${i + 1}`, w])) as CSSProperties}
      data-editing={cursor ? "" : undefined} data-bar={shown ? "" : undefined} data-active-column={shown && marked ? index + 1 : undefined}>
      <div className="vn-columns" ref={slotRef} />
      {editable && widths.slice(1).map((_, i) => (
        <Handle key={i} className="vn-column-handle vn-resize-ew touch-none" data-dragging={live?.handle === i ? "" : undefined}
          style={{ left: `calc((100% - ${widths.length - 1} * var(--vn-column-gap)) * ${before(i)} + ${i} * var(--vn-column-gap))` }}
          aria-label={t("columns.resize", { a: i + 1, b: i + 2 })} aria-description={t("columns.resizeHint")}
          aria-valuenow={Math.round(widths[i]!)} aria-valuemin={MIN_COLUMN_WIDTH} aria-valuemax={Math.round(widths[i]! + widths[i + 1]! - MIN_COLUMN_WIDTH)}
          aria-valuetext={t("columns.resizeValue", { a: i + 1, wa: Math.round(widths[i]!), b: i + 2, wb: Math.round(widths[i + 1]!) })}
          onKey={onHandleKey(i)} onBlur={settle} onPointerDown={down(i)} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}>
          <span aria-hidden="true" className="vn-column-mark" />
          {live?.handle === i && (
            <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap">
              <Chip tone={live.snapped ? "info" : "neutral"}><span className="inline-flex items-center gap-1">{live.snapped && <Icon name="snap" size={14} />}{ratioLabel(widths)}</span></Chip>
            </span>
          )}
        </Handle>
      ))}
      {editable && <span role="status" contentEditable={false} className="sr-only">{message}</span>}
      {shown && (
        <ColumnBar ref={bar} row={row} ratioId={ratioId} editor={editor} rowId={block.id} widths={widths} index={index} onSave={save}
          onPick={(i) => setPicked(block.children[i]!.id)} onAnnounce={setMessage} focusFirst={() => stops()[0]?.focus()} onLost={hide} onKey={onKey} keyboard={keyboard}
          onKeyDownCapture={() => { keyboard.current = true; }} onPointerDownCapture={() => { keyboard.current = false; }}
          onPointerEnter={() => { setMarked(true); enter(); }} onPointerLeave={(e) => { setMarked(focused()); leave(e); }}
          onFocus={() => setMarked(true)} onBlur={() => { if (!hover.current) setMarked(false); settle(); }} />
      )}
    </div>
  );
}
