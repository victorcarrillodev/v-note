import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { GRID, MAX_HEIGHT, MIN_HEIGHT, clampHeight } from "@vnote/modules/content";
import { ExpandableFrame, IconButton, type IconName } from "@vnote/shared/design";
import { CanvasControls } from "../../diagram/ui/CanvasControls";
import { useGridPrefs, type GridPrefs } from "./gridPrefs";

type CanvasZoom = { level: number; min: number; max: number; onIn: () => void; onOut: () => void; onFit: () => void; onReset: () => void };
type CanvasHistory = { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };

type Props = {
  testId: string;
  /** Nombre del grupo cuando no está ampliado (p. ej. «Lienzo del diagrama»). */
  label: string;
  /** Alto guardado; sin él se usa `defaultHeight`. */
  height: number | undefined;
  defaultHeight: number;
  /** Se llama UNA vez por gesto, al soltar (o con cada pulsación de teclado): el llamante registra un paso de historial. */
  onHeightChange: (height: number) => void;
  /** Controles propios del bloque (insertar forma, agregar globo…), a la izquierda de la barra. */
  toolbar?: ReactNode;
  zoom: CanvasZoom;
  history: CanvasHistory;
  /** Avisa cuando cambia el ancho disponible (la ventana o la barra lateral): quien dibuja decide si reencuadra. */
  onWidthChange?: (width: number) => void;
  onGridChange?: (grid: GridPrefs) => void;
  /** Paneles acoplados a los lados; solo se muestran en la vista ampliada (estilo diagrams.net). */
  sidebars?: { left?: ReactNode; right?: ReactNode };
  /** Avisa al abrir o cerrar la vista ampliada, para que quien dibuja prepare los paneles. */
  onExpandedChange?: (expanded: boolean) => void;
  children: ReactNode;
};

const TOOL = "[@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";

/**
 * Marco compartido de diagramas y mapas (spec 004, DP-1): alto ajustable, vista ampliada, barra de herramientas, zoom,
 * cuadrícula, deshacer/rehacer y aviso de cambio de ancho. Al ampliar, el MISMO `ExpandableFrame` se coloca en posición fija
 * sobre la ventana (sin remontarlo), conservando selección, zoom y texto a medio escribir (DP-2, RF-3, CL-9).
 */
export function CanvasFrame({ testId, label, height, defaultHeight, onHeightChange, toolbar, zoom, history, onWidthChange, onGridChange, sidebars, onExpandedChange, children }: Props) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [grid, setGrid] = useGridPrefs();
  const saved = clampHeight(height, defaultHeight);
  const shown = preview ?? saved;

  useEffect(() => { onGridChange?.(grid); }, [grid, onGridChange]);
  useEffect(() => { onExpandedChange?.(expanded); }, [expanded, onExpandedChange]);

  // --- alto: teclado y puntero ---
  const drag = useRef<{ startY: number; startH: number; last: number } | null>(null);
  const keyResize = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const step = (e.shiftKey ? 5 : 1) * GRID * (e.key === "ArrowDown" ? 1 : -1);
    const next = clampHeight(saved + step);
    if (next !== saved) onHeightChange(next);
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
    drag.current = { startY: e.clientY, startH: saved, last: saved };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d) return;
    d.last = clampHeight(d.startH + (e.clientY - d.startY));
    setPreview(d.last);
  };
  const up = () => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    setPreview(null);
    if (d.last !== d.startH) onHeightChange(d.last);
  };
  const cancel = () => { drag.current = null; setPreview(null); };

  // --- cambios de ancho ---
  const lastWidth = useRef<number | null>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || !onWidthChange) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (w !== lastWidth.current) { lastWidth.current = w; onWidthChange(w); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [onWidthChange]);

  // --- vista ampliada ---
  const toggle = useCallback(() => setExpanded((v) => !v), []);
  const onShortcut = (e: KeyboardEvent<HTMLDivElement>) => {
    // Ctrl/Cmd + Mayús + F amplía o sale (con el foco dentro del lienzo; no choca con los atajos del editor de bloques).
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); setExpanded((v) => !v); }
  };

  const tool = (icon: IconName, name: string, onClick: () => void, opts: { disabled?: boolean; pressed?: boolean } = {}) => (
    <IconButton icon={icon} label={name} onClick={onClick} disabled={opts.disabled} {...(opts.pressed !== undefined ? { "aria-pressed": opts.pressed } : {})} className={TOOL} />
  );

  return (
    <ExpandableFrame
      ref={root}
      testId={testId}
      dataCanvasFrame
      expanded={expanded}
      onExpandedChange={setExpanded}
      label={label}
      expandedLabel={t("canvas.frame.expandedView")}
      height={shown}
      onKeyDown={onShortcut}
      className="group/frame hover:border-[var(--c-border-control)] focus-within:border-[var(--c-border-control)]"
    >
      <div role="toolbar" aria-label={t("canvas.frame.tools")} className="flex flex-wrap items-center gap-0.5 border-b border-[var(--c-border)] px-1.5 py-1 text-[length:var(--text-ui-size)]">
        {toolbar}
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
        {tool("undo", t("canvas.frame.undo"), history.onUndo, { disabled: !history.canUndo })}
        {tool("redo", t("canvas.frame.redo"), history.onRedo, { disabled: !history.canRedo })}
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-[var(--c-border)]" />
        <span role="group" aria-label={t("canvas.frame.grid")} className="flex items-center gap-0.5">
          {tool("grid", t("canvas.frame.showGrid"), () => setGrid({ show: !grid.show }), { pressed: grid.show })}
          {tool("snap", t("canvas.frame.snapGrid"), () => setGrid({ snap: !grid.snap }), { pressed: grid.snap })}
        </span>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-[var(--c-border)]" />
        {tool(expanded ? "exitFullscreen" : "fullscreen", expanded ? t("canvas.frame.exit") : t("canvas.frame.expand"), toggle)}
        </span>
      </div>
      <div className="flex min-h-0 flex-1">
        {expanded ? sidebars?.left : null}
        <div className="relative min-w-0 flex-1">
          {children}
          <CanvasControls zoom={zoom.level} minZoom={zoom.min} maxZoom={zoom.max} onZoomIn={zoom.onIn} onZoomOut={zoom.onOut} onFit={zoom.onFit} onReset={zoom.onReset} />
        </div>
        {expanded ? sidebars?.right : null}
      </div>
      {!expanded && (
        <div
          role="separator" aria-orientation="horizontal" aria-label={t("canvas.frame.resize")} aria-description={t("canvas.frame.resizeHint")}
          aria-valuenow={shown} aria-valuemin={MIN_HEIGHT} aria-valuemax={MAX_HEIGHT} tabIndex={0}
          onKeyDown={keyResize} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
          style={{ touchAction: "none" }}
          className="vn-resize-ns flex h-2.5 shrink-0 items-center justify-center border-t border-[var(--c-border)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)] focus-visible:bg-[var(--c-raised)] [@media(pointer:coarse)]:h-5"
        >
          <span aria-hidden="true" className="h-0.5 w-8 rounded-[var(--radius-full)] bg-[var(--c-border-control)] opacity-60" />
        </div>
      )}
    </ExpandableFrame>
  );
}
