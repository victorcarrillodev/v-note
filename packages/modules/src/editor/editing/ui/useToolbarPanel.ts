import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Panel de un botón de la barra de formato (spec 013, T-013: antes copiado en ColorsButton y UnderlineButton).
 * Lo coloca bajo el botón y dentro de la ventana mientras está abierto, y lo cierra con Escape o al pulsar fuera del botón y del panel.
 */
export function useToolbarPanel(fallbackWidth: number) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = root.current?.getBoundingClientRect();
      if (!r) return;
      const w = panel.current?.offsetWidth ?? fallbackWidth;
      setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: r.bottom + 6 });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [open, fallbackWidth]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { const n = e.target as Node; if (!root.current?.contains(n) && !panel.current?.contains(n)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc, true); };
  }, [open]);
  return { open, setOpen, at, root, panel };
}
