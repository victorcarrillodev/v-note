import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { chooseCompute } from "../application/chartWorker";
import { resolveSource, withResolved, type SourceIssue } from "../application/resolveSource";
import { buildDataset, type Dataset } from "../domain/dataset";
import { serializeSpec, type ChartSpec } from "../domain/spec";
import { useCharts } from "./ChartsContext";

/** Dibuja solo cuando el bloque entra en pantalla (RF-9.3). Sin IntersectionObserver se considera visible. */
export function useVisible(ref: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

/** Ancho disponible del contenedor (RF-6.7, CL-9). */
export function useWidth(ref: RefObject<Element | null>, fallback = 600): number {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => { const r = el.getBoundingClientRect().width; if (r > 0) setW(Math.round(r)); };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/** Datos listos: recalcula la tabla si la gráfica está ligada (al montar, al cambiar la base) y calcula el dataset (en worker si es grande). */
export function useChartData(spec: ChartSpec, onResolved: (next: ChartSpec) => void, enabled: boolean): { dataset: Dataset | null; issue: SourceIssue | null; sourceName: string } {
  const { source, compute: remote } = useCharts();
  const [issue, setIssue] = useState<SourceIssue | null>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [sourceName, setSourceName] = useState("");
  const latest = useRef(spec); latest.current = spec;
  const emit = useRef(onResolved); emit.current = onResolved;
  const key = spec.source ? JSON.stringify(spec.source) : "";

  useEffect(() => {
    if (!enabled || !spec.source || !source) { setIssue(null); return; }
    let alive = true;
    const run = async () => {
      const src = latest.current.source;
      if (!src) return;
      const r = await resolveSource(src, source);
      if (!alive) return;
      if (!r.ok) { setIssue(r.reason); return; }
      setIssue(null);
      const next = withResolved(latest.current, r.table);
      if (serializeSpec(next) !== serializeSpec(latest.current)) emit.current(next);
      void source.list().then((l) => alive && setSourceName(l.find((d) => d.id === src.databaseId)?.name ?? ""));
    };
    void run();
    const off = source.subscribe?.(() => { void run(); });
    return () => { alive = false; off?.(); };
  }, [key, source, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const compute = useMemo(() => chooseCompute(remote), [remote]);
  const data = useMemo(() => serializeSpec(spec), [spec]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void compute(latest.current).then((d) => alive && setDataset(d)).catch(() => alive && setDataset(buildDataset(latest.current)));
    return () => { alive = false; };
  }, [data, compute, enabled]);
  return { dataset, issue, sourceName };
}
