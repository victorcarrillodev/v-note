import { useEffect, useRef } from "react";
import type { PdfDocument } from "./pdf";

/** Dibuja una página de un PdfDocument en un lienzo `<canvas>`, cancelando el render si cambia o se desmonta. */
export function PdfPage({ doc, page, className = "block h-auto w-full" }: { doc: PdfDocument; page: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    void doc.getPage(page).then((p) => {
      const el = canvas.current;
      if (cancelled || !el) return;
      const viewport = p.getViewport({ scale: 1.5 });
      el.width = viewport.width;
      el.height = viewport.height;
      task = p.render({ canvas: el, viewport });
      task.promise.catch(() => {});
    });
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, page]);
  return <canvas ref={canvas} className={className} />;
}
