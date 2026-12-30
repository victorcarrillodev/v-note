import * as D from "@radix-ui/react-dialog";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { IconButton } from "./IconButton";
import { registerModal } from "./modalStack";

export type LightboxItem = { src?: string; alt: string; caption?: string; render?: () => ReactNode };

const MIN = 1;
const MAX = 8;
const STEP = 0.5;
const clamp = (z: number) => Math.min(MAX, Math.max(MIN, z));

/** Visor de imagen a pantalla completa: zoom, arrastre con zoom y, si hay varias, navegación con flechas. Esc o clic en el fondo lo cierran. */
export function Lightbox({ open, onOpenChange, items, index, onIndexChange }: {
  open: boolean; onOpenChange: (o: boolean) => void; items: readonly LightboxItem[]; index: number; onIndexChange?: (i: number) => void;
}) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  useEffect(() => (open ? registerModal() : undefined), [open]);
  useEffect(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, [index, open]);

  const item = items[index];
  const many = items.length > 1;
  const go = (d: number) => { if (many) onIndexChange?.((index + d + items.length) % items.length); };
  const setZ = (z: number) => { const n = clamp(z); setZoom(n); if (n === MIN) setPan({ x: 0, y: 0 }); };
  if (!item) return null;

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay data-lightbox-overlay className="fixed inset-0 z-[var(--z-scrim)] bg-[var(--c-scrim)]" />
        <D.Content
          data-lightbox
          aria-describedby={undefined}
          tabIndex={-1}
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus(); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(1);
            else if (e.key === "ArrowLeft") go(-1);
            else if (e.key === "+" || e.key === "=") setZ(zoom + STEP);
            else if (e.key === "-") setZ(zoom - STEP);
            else if (e.key === "0") setZ(1);
          }}
          className="fixed inset-0 z-[var(--z-dialog)] flex flex-col outline-none"
        >
          <D.Title className="sr-only">{item.alt}</D.Title>
          <div className="flex shrink-0 items-center justify-end gap-1 p-3 text-[var(--c-text)]">
            {many && <span className="mr-auto rounded-[var(--radius-base)] bg-[var(--c-card)] px-2 py-1 text-[length:var(--text-ui-small-size)] tabular-nums">{index + 1} / {items.length}</span>}
            <span className="inline-flex gap-1 rounded-[var(--radius-md)] bg-[var(--c-card)] p-1 shadow-[var(--elevation-2)]">
              <IconButton icon="zoomOut" label={t("lightbox.zoomOut", { defaultValue: "Alejar" })} disabled={zoom <= MIN} onClick={() => setZ(zoom - STEP)} />
              <IconButton icon="fitView" label={t("lightbox.fit", { defaultValue: "Ajustar" })} onClick={() => setZ(1)} />
              <IconButton icon="zoomIn" label={t("lightbox.zoomIn", { defaultValue: "Acercar" })} disabled={zoom >= MAX} onClick={() => setZ(zoom + STEP)} />
              <D.Close asChild><IconButton icon="close" label={t("lightbox.close", { defaultValue: "Cerrar" })} /></D.Close>
            </span>
          </div>
          <div
            data-lightbox-stage
            className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${zoom > 1 ? "cursor-move" : "cursor-pointer"}`}
            onClick={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}
            onWheel={(e) => setZ(zoom + (e.deltaY < 0 ? STEP : -STEP))}
            onPointerDown={(e) => {
              if (e.button !== 0 || zoom <= 1) return;
              drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
              try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
            }}
            onPointerMove={(e) => { const d = drag.current; if (d) setPan({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }); }}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onLostPointerCapture={() => { drag.current = null; }}
          >
            {item.render ? (
              <div
                style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                className="flex max-h-full max-w-full select-none items-center justify-center overflow-hidden rounded-[var(--radius-md)] shadow-[var(--elevation-4)]"
              >
                {item.render()}
              </div>
            ) : (
              <img
                src={item.src}
                alt={item.alt}
                draggable={false}
                style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                className="max-h-full max-w-full select-none rounded-[var(--radius-md)] object-contain shadow-[var(--elevation-4)]"
              />
            )}
            {many && (
              <>
                <span className="absolute left-3 top-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-[var(--c-card)] shadow-[var(--elevation-2)]"><IconButton icon="expand" label={t("lightbox.prev", { defaultValue: "Anterior" })} onClick={() => go(-1)} className="rotate-180" /></span>
                <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[var(--radius-md)] bg-[var(--c-card)] shadow-[var(--elevation-2)]"><IconButton icon="expand" label={t("lightbox.next", { defaultValue: "Siguiente" })} onClick={() => go(1)} /></span>
              </>
            )}
          </div>
          {item.caption && <p className="shrink-0 p-3 text-center text-[length:var(--text-ui-size)] text-[var(--c-text)]"><span className="rounded-[var(--radius-base)] bg-[var(--c-card)] px-2 py-1">{item.caption}</span></p>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
