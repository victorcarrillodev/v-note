import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, Icon, IconButton, Input, Popover, Segmented } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";
import type { DiagramMeta } from "../domain/meta";
import type { DiagramFileSaver, DiagramFlashcardPort } from "../ports/diagramPorts";
import { EXPORT_BACKGROUNDS, exportDiagram, type ExportBackground } from "../application/exportDiagram";
import { copyDiagramPng, rasterizeSvg, themeBackground } from "./exportDiagramDom";
import { DiagramStyleBar } from "./DiagramStyleBar";
import { StudyCovers, StudyToolbar, useDiagramStudyMode, type StudyLabel } from "./StudyOcclusionOverlay";

export const SHELL_MIN_H = 200;
export const SHELL_MAX_H = 1200;
const STEP_H = 80;

export type DiagramShellProps = {
  children: ReactNode;
  /** `false` con la página bloqueada (RF-5): sin edición, pero con zoom, exportación, repaso y pantalla completa. */
  editable: boolean;
  meta?: DiagramMeta | undefined;
  onMetaChange?: ((patch: Partial<DiagramMeta>) => void) | undefined;
  /** Herramientas propias del editor alojado (formas, conectores…). */
  tools?: ReactNode;
  history?: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void } | undefined;
  zoom?: { zoomIn: () => void; zoomOut: () => void; reset: () => void; fit: () => void } | undefined;
  grid?: { on: boolean; toggle: () => void } | undefined;
  study?: { labels: StudyLabel[]; flashcards?: DiagramFlashcardPort | undefined } | undefined;
  exporter?: { getSvg: () => string | null | Promise<string | null>; saver: DiagramFileSaver } | undefined;
  height?: number | undefined;
  onHeightChange?: ((h: number) => void) | undefined;
};

/** Título o pie de figura de un diagrama: texto fantasma que se edita al pulsar. Lo comparten el marco y el lienzo libre. */
export function DiagramMetaField({ kind, value, canEdit, onChange }: { kind: "title" | "caption"; value: string; canEdit: boolean; onChange: (v: string | undefined) => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  if (canEdit && (editing || value)) {
    return <Input aria-label={t(`diagrams.shell.${kind}Placeholder`)} placeholder={t(`diagrams.shell.${kind}Placeholder`)} defaultValue={value} autoFocus={editing && !value}
      onBlur={(e) => { setEditing(false); if (e.target.value.trim() !== value) onChange(e.target.value.trim() || undefined); }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }}
      className={kind === "title" ? "font-semibold" : "text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]"} />;
  }
  if (value) return kind === "title" ? <h3 className="text-[length:var(--text-ui-size)] font-semibold">{value}</h3> : <figcaption className="text-center text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{value}</figcaption>;
  return canEdit ? <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>{t(`diagrams.shell.${kind === "title" ? "addTitle" : "addCaption"}`)}</Button> : null;
}

/**
 * Marco único de los diagramas (spec 017, RF-1, RF-5, RF-20): título y pie de figura, barra con deshacer, zoom,
 * cuadrícula, estilo, repaso, exportación, pantalla completa y altura. El editor especializado va en `children`.
 * Pantalla completa usa la API del navegador: sin capas `fixed` propias.
 */
export function DiagramShell(p: DiagramShellProps) {
  const { t } = useTranslation();
  const toasts = useToasts();
  const root = useRef<HTMLElement>(null);
  const [full, setFull] = useState(false);
  const [panelOn, setPanelOn] = useState(true);
  // La pantalla completa también se cierra con Esc: se sigue el estado real del navegador.
  useEffect(() => { const on = () => setFull(document.fullscreenElement === root.current); document.addEventListener("fullscreenchange", on); return () => document.removeEventListener("fullscreenchange", on); }, []);
  const [bg, setBg] = useState<ExportBackground>("theme");
  const study = useDiagramStudyMode(p.study?.labels.map((l) => l.id) ?? []);
  const canEdit = p.editable && !!p.onMetaChange;
  const height = Math.min(SHELL_MAX_H, Math.max(SHELL_MIN_H, p.height ?? 420));

  const toggleFull = async () => {
    const el = root.current;
    if (!el?.requestFullscreen) return;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    else await el.requestFullscreen().catch(() => {});
    setFull(!!document.fullscreenElement);
  };
  const notify = (ok: boolean, msg: "saved" | "copied") => toasts.add({ key: `diagram-export-${ok ? msg : "failed"}`, tone: ok ? "success" : "info", message: t(`diagrams.export.${ok ? msg : "failed"}`) });
  const save = async (format: "svg" | "png") => {
    const svg = await p.exporter?.getSvg();
    if (!svg || !p.exporter) return notify(false, "saved");
    const r = await exportDiagram({ svg, format, background: bg, themeColor: themeBackground(), ...(p.meta?.title ? { title: p.meta.title } : {}) }, { saver: p.exporter.saver, rasterize: rasterizeSvg });
    notify(r.ok, "saved");
  };
  const copy = async () => {
    const svg = await p.exporter?.getSvg();
    notify(!!svg && (await copyDiagramPng(svg, bg)), "copied");
  };
  // Vista ampliada (estilo diagrams.net): las herramientas del editor y el estilo pasan a un panel «Formato» a la derecha; Ctrl/Cmd+Mayús+K lo oculta.
  const sidePanel = full && p.editable && panelOn;
  const styleBar = canEdit ? <DiagramStyleBar value={{ look: p.meta?.look ?? "clean", scheme: p.meta?.scheme ?? "semantic" }} onChange={(patch) => p.onMetaChange!(patch)} /> : null;
  const onKey = (e: ReactKeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "k" && full) { e.preventDefault(); setPanelOn((v) => !v); } };
  return (
    <figure ref={root} onKeyDown={onKey} data-diagram-shell data-locked={!p.editable || undefined} className="m-0 flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-2">
      <header className="flex flex-wrap items-center gap-2">
        <div className="min-w-fit flex-1"><DiagramMetaField kind="title" value={p.meta?.title ?? ""} canEdit={canEdit} onChange={(v) => p.onMetaChange!({ title: v })} /></div>
        <div role="toolbar" aria-label={t("diagrams.shell.tools")} className="flex flex-wrap items-center gap-1">
          {p.editable && !sidePanel && p.tools}
          {p.editable && p.history && (
            <>
              <IconButton icon="undo" label={t("diagrams.shell.undo")} disabled={!p.history.canUndo} onClick={p.history.undo} />
              <IconButton icon="redo" label={t("diagrams.shell.redo")} disabled={!p.history.canRedo} onClick={p.history.redo} />
            </>
          )}
          {p.zoom && (
            <span role="group" aria-label={t("diagrams.shell.zoomReset")} className="flex items-center">
              <IconButton icon="zoomOut" label={t("diagrams.shell.zoomOut")} onClick={p.zoom.zoomOut} />
              <IconButton icon="zoomIn" label={t("diagrams.shell.zoomIn")} onClick={p.zoom.zoomIn} />
              <IconButton icon="fitView" label={t("diagrams.shell.zoomFit")} onClick={p.zoom.fit} />
            </span>
          )}
          {p.editable && p.grid && <IconButton icon="grid" label={t("diagrams.shell.grid")} aria-pressed={p.grid.on} onClick={p.grid.toggle} />}
          {!sidePanel && styleBar}
          {p.study && !study.active && <Button variant="ghost" size="sm" onClick={study.toggle}><Icon name="flashcard" />{t("diagrams.study.button")}</Button>}
          {p.exporter && (
            <Popover align="end" trigger={<Button variant="ghost" size="sm"><Icon name="export" />{t("diagrams.export.button")}</Button>}>
              <div className="flex w-60 flex-col gap-2">
                <Segmented compact label={t("diagrams.export.background")} value={bg} onChange={(v) => setBg(v as ExportBackground)}
                  options={EXPORT_BACKGROUNDS.map((b) => ({ value: b, label: t(`diagrams.export.bg${b[0]!.toUpperCase()}${b.slice(1)}`) }))} />
                <Button size="sm" onClick={() => void save("png")}>{t("diagrams.export.savePng")}</Button>
                <Button size="sm" variant="secondary" onClick={() => void save("svg")}>{t("diagrams.export.saveSvg")}</Button>
                <Button size="sm" variant="secondary" onClick={() => void copy()}>{t("diagrams.export.copyPng")}</Button>
              </div>
            </Popover>
          )}
          {p.editable && p.onHeightChange && (
            <>
              <IconButton icon="shorter" label={t("diagrams.shell.shorter")} disabled={height <= SHELL_MIN_H} onClick={() => p.onHeightChange!(Math.max(SHELL_MIN_H, height - STEP_H))} />
              <IconButton icon="taller" label={t("diagrams.shell.taller")} disabled={height >= SHELL_MAX_H} onClick={() => p.onHeightChange!(Math.min(SHELL_MAX_H, height + STEP_H))} />
            </>
          )}
          <IconButton icon={full ? "exitFullscreen" : "fullscreen"} label={t(full ? "diagrams.shell.exitExpand" : "diagrams.shell.expand")} onClick={() => void toggleFull()} />
        </div>
      </header>
      {p.study && <StudyToolbar labels={p.study.labels} study={study} title={p.meta?.title} flashcards={p.study.flashcards} />}
      <div className={full ? "flex min-h-0 flex-1 gap-2" : "flex"}>
        <div role="region" aria-label={t("diagrams.shell.canvas")} className="relative min-w-0 flex-1 overflow-hidden rounded-[var(--radius-md)]" style={full ? { height: "100%" } : { height }}>
          {p.children}
          {p.study && <StudyCovers labels={p.study.labels} study={study} />}
        </div>
        {sidePanel && (
          <aside aria-label={t("diagrams.shell.format")} data-diagram-panel="format" className="flex w-64 shrink-0 flex-col gap-2 overflow-y-auto border-l border-[var(--c-border)] pl-2 text-[length:var(--text-ui-size)]">
            <h3 className="m-0 text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text-muted)]">{t("diagrams.shell.format")}</h3>
            <div className="flex flex-wrap items-center gap-1">{p.tools}{styleBar}</div>
          </aside>
        )}
      </div>
      <DiagramMetaField kind="caption" value={p.meta?.caption ?? ""} canEdit={canEdit} onChange={(v) => p.onMetaChange!({ caption: v })} />
    </figure>
  );
}
