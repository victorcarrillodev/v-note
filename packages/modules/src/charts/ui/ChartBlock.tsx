import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@vnote/shared/design";
import { describeChart } from "../domain/describe";
import { buildScene } from "../domain/buildScene";
import { makeFormatter } from "../domain/format";
import { CHART_OPEN_EVENT, parseSpec, serializeSpec, type ChartSpec } from "../domain/spec";
import { ChartCanvas } from "./ChartCanvas";
import { ChartPanel } from "./ChartPanel";
import { useCharts } from "./ChartsContext";
import { browserSaver, exportChart, readTheme, type ExportKind } from "./exportActions";
import { useChartData, useVisible, useWidth } from "./useChartData";

const PERSIST_MS = 400;

function UnknownChart(_: { raw: string }) {
  const { t } = useTranslation();
  return (
    <div role="note" className="w-full rounded-[var(--radius-base)] border border-dashed p-3" contentEditable={false} data-chart-unknown="">
      <strong>{t("charts.unknown.title")}</strong>
      <p className="m-0 text-[var(--c-text-muted)]">{t("charts.unknown.body")}</p>
    </div>
  );
}

/** Bloque «Gráfica» del editor. `value` es el JSON del bloque; `onChange` guarda una sola vez tras una pausa (D-2, riesgo Yjs). */
export function ChartBlock({ blockId, value, onChange, readOnly }: { blockId: string; value: string; onChange: (data: string) => void; readOnly: boolean }) {
  const parsed = useMemo(() => parseSpec(value), [value]);
  if (parsed.kind === "unknown") return <UnknownChart raw={parsed.raw} />;
  return <KnownChart blockId={blockId} value={value} initial={parsed.spec} onChange={onChange} readOnly={readOnly} />;
}

function KnownChart({ blockId, value, initial, onChange, readOnly }: { blockId: string; value: string; initial: ChartSpec; onChange: (data: string) => void; readOnly: boolean }) {
  const { t, i18n } = useTranslation();
  const { saver } = useCharts();
  const root = useRef<HTMLDivElement>(null);
  const isNew = value === "";
  const [spec, setSpec] = useState(initial);
  const [open, setOpen] = useState(isNew && !readOnly);
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set());
  const [showTable, setShowTable] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const fresh = useRef(isNew);
  const lastWritten = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const emit = useRef(onChange); emit.current = onChange;

  const flush = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (pending.current !== null && pending.current !== lastWritten.current) { lastWritten.current = pending.current; emit.current(pending.current); }
    pending.current = null;
  }, []);
  const apply = useCallback((next: ChartSpec) => {
    setSpec(next); fresh.current = false;
    pending.current = serializeSpec(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, PERSIST_MS);
  }, [flush]);
  useEffect(() => flush, [flush]);
  // Cambios que llegan de fuera (otro equipo, deshacer): se leen de nuevo si no son los propios.
  useEffect(() => { if (value !== lastWritten.current && pending.current === null) { lastWritten.current = value; const p = parseSpec(value); if (p.kind === "ok") setSpec(p.spec); } }, [value]);
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent<{ id: string }>).detail?.id === blockId && !readOnly) setOpen(true); };
    window.addEventListener(CHART_OPEN_EVENT, on);
    return () => window.removeEventListener(CHART_OPEN_EVENT, on);
  }, [blockId, readOnly]);

  const visible = useVisible(root);
  const width = useWidth(root);
  const fmt = useMemo(() => makeFormatter(i18n.language), [i18n.language]);
  const { dataset, issue, sourceName } = useChartData(spec, apply, visible);
  const desc = useMemo(() => (dataset ? describeChart(spec, dataset, fmt, {
    type: t("charts.a11y.type", { type: t(`charts.types.${spec.type}`) }), seriesWord: (n) => t("charts.a11y.series", { count: n }), range: (min, max) => t("charts.a11y.range", { min, max }), noData: t("charts.a11y.noData"), untitled: t("charts.untitled"),
  }) : ""), [spec, dataset, fmt, t]);

  const toggle = useCallback((i: number) => setHidden((h) => { const n = new Set(h); if (n.has(i)) n.delete(i); else n.add(i); return n; }), []);
  const doExport = async (kind: ExportKind) => {
    if (!dataset) return;
    const scene = buildScene(spec, dataset, width, fmt, hidden);
    const r = await exportChart(kind, { scene, theme: readTheme(root.current), title: spec.style.title || t("charts.untitled"), desc, table: spec.table, saver: saver ?? browserSaver });
    setStatus(r.ok ? t("charts.export.done") : t("charts.export.failed", { reason: r.reason }));
  };

  return (
    <div ref={root} className="w-full rounded-[var(--radius-base)] border border-[var(--c-border)] p-2" contentEditable={false} data-chart-block="" data-chart-type={spec.type}>
      <div className="mb-1 flex flex-wrap items-center justify-end gap-1" role="toolbar" aria-label={t("charts.block")}>
        {spec.source && sourceName && <span className="mr-auto text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("charts.source.linked", { name: sourceName })}</span>}
        {readOnly && <span className="mr-auto text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("charts.lock")}</span>}
        <Button size="sm" variant="ghost" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>{showTable ? t("charts.a11y.hideTable") : t("charts.a11y.showTable")}</Button>
        <Button size="sm" variant="ghost" onClick={() => void doExport("png")}>{t("charts.export.png")}</Button>
        <Button size="sm" variant="ghost" onClick={() => void doExport("pngTransparent")}>{t("charts.export.pngTransparent")}</Button>
        <Button size="sm" variant="ghost" onClick={() => void doExport("svg")}>{t("charts.export.svg")}</Button>
        <Button size="sm" variant="ghost" onClick={() => void doExport("csv")}>{t("charts.export.csv")}</Button>
        {!readOnly && <Button size="sm" onClick={() => setOpen(true)}>{t("charts.edit")}</Button>}
      </div>
      {dataset ? <ChartCanvas spec={spec} dataset={dataset} width={width} fmt={fmt} desc={desc} hidden={hidden} onToggle={toggle} showTable={showTable} readOnly={readOnly} /> : <div aria-busy="true" style={{ height: spec.style.height }} />}
      {issue && <p role="status" className="m-0 text-[length:var(--text-note-size)] text-[var(--c-warning)]">{t(`charts.source.${issue}`)}</p>}
      <div role="status" aria-live="polite" className="sr-only">{status}</div>
      {!readOnly && <ChartPanel open={open} onClose={() => { setOpen(false); flush(); }} spec={spec} dataset={dataset} issue={issue} isNew={fresh.current} onChange={apply} />}
    </div>
  );
}
