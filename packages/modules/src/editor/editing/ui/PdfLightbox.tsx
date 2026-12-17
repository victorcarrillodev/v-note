import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { parseAssetUrl, type AssetStore } from "@vnote/modules/content";
import { openPdf, type PdfDocument } from "@vnote/modules/content/ui";
import { Lightbox, type LightboxItem } from "@vnote/shared/design";
import type { PdfViewerTarget } from "./PdfViewButton";

function PdfCanvas({ doc, page }: { doc: PdfDocument; page: number }) {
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
  return <canvas ref={canvas} className="block h-auto max-h-full w-auto max-w-full bg-[var(--c-card)] object-contain" />;
}

/** Visor de PDF a pantalla completa reutilizando Lightbox (zoom, arrastre, páginas y cierre con Esc). */
export function PdfLightbox({ target, assets, resolveUrl, onClose }: {
  target: PdfViewerTarget | null;
  assets: AssetStore | null;
  resolveUrl?: ((url: string) => Promise<string>) | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [doc, setDoc] = useState<PdfDocument | null>(null);
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!target) { setDoc(null); setPage(0); setFailed(false); return; }
    let cancelled = false;
    let opened: PdfDocument | null = null;
    setDoc(null);
    setPage(0);
    setFailed(false);

    void (async () => {
      let bytes: Uint8Array | null = null;
      const hash = parseAssetUrl(target.url);
      if (hash && assets) {
        bytes = await assets.get(hash);
      }
      if (!bytes) {
        const src = resolveUrl ? await resolveUrl(target.url) : target.url;
        const res = await fetch(src);
        if (!res.ok) throw new Error("fetch");
        bytes = new Uint8Array(await res.arrayBuffer());
      }
      const loaded = await openPdf(bytes);
      if (cancelled) { void loaded.loadingTask.destroy(); return; }
      opened = loaded;
      setDoc(loaded);
    })().catch(() => { if (!cancelled) setFailed(true); });

    return () => {
      cancelled = true;
      void opened?.loadingTask.destroy();
    };
  }, [target, assets, resolveUrl]);

  const items: LightboxItem[] = useMemo(() => {
    if (!target) return [];
    if (failed) {
      return [{ alt: target.name, render: () => <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--c-card)] px-4 py-3 text-[var(--c-danger)]">{t("pdfView.failed")}</p> }];
    }
    if (!doc) {
      return [{ alt: target.name, render: () => <p role="status" className="rounded-[var(--radius-md)] bg-[var(--c-card)] px-4 py-3 text-[var(--c-text)]">{t("pdfView.loading")}</p> }];
    }
    return Array.from({ length: doc.numPages }, (_, i) => ({
      alt: `${target.name} (${i + 1}/${doc.numPages})`,
      ...(target.caption ? { caption: target.caption } : {}),
      render: () => <PdfCanvas doc={doc} page={i + 1} />,
    }));
  }, [target, doc, failed, t]);

  return (
    <Lightbox
      open={target !== null}
      onOpenChange={(o) => { if (!o) onClose(); }}
      items={items}
      index={page}
      onIndexChange={setPage}
    />
  );
}
