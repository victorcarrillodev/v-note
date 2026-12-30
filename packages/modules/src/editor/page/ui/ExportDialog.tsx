import { coreText } from "@vnote/shared/i18n";
import { useEffect, useRef, useState } from "react";
import { drawMermaidForExport } from "../../editing/ui/study/MermaidBlock";
import { ProgressIndicator } from "@vnote/shared/design";
import { InlineAlert } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { AssetStore } from "@vnote/modules/content";
import type { WorkspaceController } from "../../session/ui/controller";
import { useOptionalTheme } from "@vnote/modules/settings/ui";
import { exportPaletteFor } from "./exportPalette";
import { Button, Checkbox, Dialog, Dropdown, FIELD, MUTED, Radio } from "@vnote/shared/design";

/** Lo que cada plataforma aporta para entregar la exportación: guardar el HTML o abrir el diálogo de impresión (para guardar como PDF). */
export type ExportRuntime = {
  /** Devuelve la ruta donde quedó el archivo, si la plataforma la conoce (en la web lo descarga el navegador). */
  saveHtml(fileName: string, html: string): Promise<string | void>;
  printHtml(html: string): Promise<void>;
};

const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Nombre de archivo seguro a partir del título: sin separadores de ruta, puntos finales ni nombres reservados de Windows. */
export function exportFileName(title: string, ext: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80).replace(/[. ]+$/, "").trim();
  const base = cleaned || "Sin título";
  const safe = WINDOWS_RESERVED_NAME.test(base) ? `_${base}` : base;
  return `${safe}.${ext}`;
}

type Phase = "idle" | "running" | "done";

/** Exportar una página a HTML o PDF, con o sin hijas (RF-24). Muestra el avance, se puede cancelar y avisa de los adjuntos que faltan. */
export function ExportDialog({ controller, pageId, assets, runtime, onClose }: { controller: WorkspaceController; pageId: string; assets: AssetStore; runtime: ExportRuntime; onClose: () => void }) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<"html" | "pdf">("html");
  const theme = useOptionalTheme();
  /** Aspecto de ESTA exportación (RF-6.5): no se conserva; al reabrir el diálogo vuelve a «Estándar». */
  const [look, setLook] = useState<"standard" | "theme">("standard");
  const [withChildren, setWithChildren] = useState(false);
  const [views, setViews] = useState<{ id: string; name: string }[]>([]);
  const [viewId, setViewId] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState({ done: 0, total: 1 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const ac = useRef<AbortController | null>(null);

  useEffect(() => { void controller.exportViews(pageId).then((v) => { setViews(v); setViewId(v[0]?.id ?? ""); }); }, [controller, pageId]);
  useEffect(() => () => ac.current?.abort(), []);

  const title = (() => {
    const find = (ns: ReturnType<typeof controller.getSnapshot>["tree"]): string | null => { for (const n of ns) { if (n.page.id === pageId) return n.page.title; const r = find(n.children); if (r !== null) return r; } return null; };
    return find(controller.getSnapshot().tree) ?? "";
  })();

  const run = async () => {
    setError(null); setNotice(null); setWarning(null); setPhase("running"); setProgress({ done: 0, total: 1 });
    const controllerAbort = new AbortController();
    ac.current = controllerAbort;
    try {
      const r = await controller.exportPages(pageId, { withChildren, ...(viewId ? { viewId } : {}), assets, mermaid: drawMermaidForExport, signal: controllerAbort.signal, onProgress: (done, total) => setProgress({ done, total }), ...(theme && look === "theme" ? { palette: exportPaletteFor(theme.mode, theme.resolved === "dark") } : {}) });
      if (!r.ok) { setError(coreText(r.error.message)); setPhase("idle"); return; }
      if (r.value.status === "cancelled") { setNotice(t("export.cancelled")); setPhase("idle"); return; }
      const { html, report } = r.value;
      const savedTo = format === "html" ? await runtime.saveHtml(exportFileName(title, "html"), html) : await runtime.printHtml(html);
      if (!savedTo && report.missing.length === 0 && report.warnings.length === 0) { onClose(); return; }
      setNotice([...(savedTo ? [t("export.savedTo", { path: savedTo })] : [])].join(" "));
      setWarning([...(report.missing.length ? [t("export.missing", { names: report.missing.map((m) => m.name || m.url).join(", ") })] : []), ...report.warnings].join(" "));
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    } finally { ac.current = null; }
  };

  const running = phase === "running";
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !running) onClose(); }} title={t("export.title")} description={t("export.description")}
      footer={running ? (
        <Button onClick={() => ac.current?.abort()}>{t("export.cancel")}</Button>
      ) : (
        <>
          {phase !== "done" && <Button onClick={onClose}>{t("page.cancel")}</Button>}
          {phase !== "done" && <Button variant="primary" onClick={() => void run()}>{t("export.run")}</Button>}
        </>
      )}>
          <fieldset className="mb-2 flex gap-4" disabled={running}>
            <legend className="sr-only">{t("export.format")}</legend>
            <label className="flex items-center gap-1"><Radio name="export-format" checked={format === "html"} onChange={() => setFormat("html")} /> HTML</label>
            <label className="flex items-center gap-1"><Radio name="export-format" checked={format === "pdf"} onChange={() => setFormat("pdf")} /> PDF</label>
          </fieldset>
          {format === "pdf" && <p className={`mb-2 ${MUTED}`}>{t("export.pdfHint")}</p>}

          {theme && (
            <fieldset className="mb-2 flex flex-wrap gap-4" disabled={running}>
              <legend className="mb-1 text-[length:var(--text-ui-small-size)] font-medium">{t("export.look")}</legend>
              <label className="flex items-center gap-1"><Radio name="export-look" checked={look === "standard"} onChange={() => setLook("standard")} /> {t("export.lookStandard")}</label>
              <label className="flex items-center gap-1"><Radio name="export-look" checked={look === "theme"} onChange={() => setLook("theme")} /> {t("export.lookTheme", { name: t(`theme.${theme.mode}`) })}</label>
            </fieldset>
          )}

          <Checkbox className="mb-2" label={t("export.withChildren")} checked={withChildren} disabled={running} onChange={setWithChildren} />

          {views.length > 1 && (
            <label className={`mb-2 ${FIELD}`}>
              {t("export.view")}
              <Dropdown value={viewId} disabled={running} onChange={(e) => setViewId(e.target.value)}>
                {views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </Dropdown>
            </label>
          )}

          {running && (
            <div className="mb-2">
              <ProgressIndicator label={t("export.progress")} done={progress.done} total={progress.total} cancelLabel={t("export.cancel")} />
            </div>
          )}
          {notice && <p role="status" className="mb-2 text-[length:var(--text-ui-small-size)]">{notice}</p>}
          {warning && <div className="mb-2"><InlineAlert tone="warning">{warning}</InlineAlert></div>}
          {error && <InlineAlert tone="error">{t("export.failed", { message: error })}</InlineAlert>}
    </Dialog>
  );
}
