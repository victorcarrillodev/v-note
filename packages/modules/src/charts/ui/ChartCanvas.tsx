import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChartSvg, PlainButton, cx } from "@vnote/shared/design";
import type { Dataset, Warning } from "../domain/dataset";
import { buildScene } from "../domain/buildScene";
import type { Formatter } from "../domain/format";
import { TOKEN_VARS, isToken, type Datum, type Scene, type Shape } from "../domain/scene";
import { TEXT_STYLE } from "../domain/svg";
import type { ChartSpec } from "../domain/spec";

export const CHART_TABLE = "w-full border-collapse text-[length:var(--text-note-size)] [&_th]:border [&_th]:border-[var(--c-border)] [&_th]:px-1.5 [&_th]:py-0.5 [&_th]:text-right [&_th:first-child]:text-left [&_td]:border [&_td]:border-[var(--c-border)] [&_td]:px-1.5 [&_td]:py-0.5 [&_td]:text-right [&_td:first-child]:text-left";

const paint = (c: string | undefined): string => (c === undefined ? "none" : isToken(c) ? TOKEN_VARS[c] : c);
const tokenOf = (t: keyof typeof TOKEN_VARS) => TOKEN_VARS[t];
const label = (d: Datum) => `${d.s ? `${d.s} · ` : ""}${d.c}: ${d.v}`;

type Hover = { datum: Datum; x: number; y: number };
type Interaction = { onHover(h: Hover | null): void; active: number | null };

/** Pinta una escena: la misma que usa la exportación a SVG. */
export function SceneSvg({ scene, interact, animate, ariaLabel }: { scene: Scene; interact?: Interaction; animate?: boolean; ariaLabel?: string }) {
  let di = -1;
  const el = (s: Shape, i: number): ReactNode => {
    if (s.k === "text") {
      const st = TEXT_STYLE[s.role];
      return <text key={i} x={s.x} y={s.y} fontSize={st.size} fontWeight={st.weight} fill={s.fill ?? tokenOf(st.token)} textAnchor={s.anchor ?? "start"} {...(s.rotate ? { transform: `rotate(${s.rotate} ${s.x} ${s.y})` } : {})}>{s.text}</text>;
    }
    if (s.k === "line") return <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={tokenOf(s.stroke)} {...(s.dash ? { strokeDasharray: s.dash } : {})} />;
    if (s.k === "legend") {
      // Estática: en el lienzo interactivo la leyenda son botones HTML (un control no puede ir dentro de una imagen).
      if (interact) return null;
      return <g key={i}><rect x={s.x} y={s.y + 3} width={12} height={12} rx={2} fill={s.hidden ? "none" : s.color} stroke={s.color} /><text x={s.x + 18} y={s.y + 13} fontSize={12} fill={tokenOf("ink")}>{s.name}</text></g>;
    }
    const idx = s.datum ? ++di : -1;
    const common = {
      ...(s.datum ? { "data-datum": idx, "data-active": interact?.active === idx } : {}),
      ...(s.datum && interact ? {
        onPointerMove: (e: PointerEvent<SVGElement>) => { const r = e.currentTarget.ownerSVGElement?.getBoundingClientRect(); if (r) interact.onHover({ datum: s.datum!, x: e.clientX - r.left, y: e.clientY - r.top }); },
        onPointerLeave: () => interact.onHover(null),
      } : {}),
    };
    if (s.k === "rect") return <rect key={i} {...common} x={s.x} y={s.y} width={s.w} height={s.h} fill={paint(s.fill)} {...(s.stroke ? { stroke: paint(s.stroke) } : {})} {...(s.opacity !== undefined ? { opacity: s.opacity } : {})} />;
    if (s.k === "circle") return <circle key={i} {...common} cx={s.cx} cy={s.cy} r={s.r} fill={paint(s.fill)} {...(s.stroke ? { stroke: paint(s.stroke) } : {})} {...(s.opacity !== undefined ? { opacity: s.opacity } : {})} />;
    return <path key={i} {...common} d={s.d} {...(s.at ? { transform: `translate(${s.at[0]} ${s.at[1]})` } : {})} fill={paint(s.fill)} stroke={paint(s.stroke)} {...(s.sw ? { strokeWidth: s.sw } : {})} {...(s.opacity !== undefined ? { opacity: s.opacity } : {})} {...(s.dash ? { strokeDasharray: s.dash } : {})} />;
  };
  return <>{scene.shapes.map(el)}</>;
}

const datumShapes = (scene: Scene) => scene.shapes.filter((s): s is Exclude<Shape, { k: "line" | "text" | "legend" }> => "datum" in s && !!s.datum);

/** Centro aproximado de un elemento para anclar el tooltip cuando se llega por teclado. */
function center(s: ReturnType<typeof datumShapes>[number]): { x: number; y: number } {
  if (s.k === "rect") return { x: s.x + s.w / 2, y: s.y };
  if (s.k === "circle") return { x: s.cx, y: s.cy - s.r };
  const m = s.at ?? [0, 0];
  return { x: m[0], y: Math.max(0, m[1] - 40) };
}

function ChartTable({ spec, dataset }: { spec: ChartSpec; dataset: Dataset }) {
  const { t } = useTranslation();
  const { categories, series, points } = dataset;
  if (points.length) {
    return (
      <table className={CHART_TABLE} aria-label={t("charts.a11y.table")}>
        <thead><tr><th scope="col">X</th><th scope="col">Y</th></tr></thead>
        <tbody>{points.slice(0, 200).map((p, i) => <tr key={i}><th scope="row">{p.x}</th><td>{p.y}</td></tr>)}</tbody>
      </table>
    );
  }
  const first = spec.table.columns[spec.mapping.x ?? 0] ?? "";
  return (
    <table className={CHART_TABLE} aria-label={t("charts.a11y.table")}>
      <thead><tr><th scope="col">{first}</th>{series.map((s) => <th scope="col" key={s.index}>{s.name}</th>)}</tr></thead>
      <tbody>{categories.slice(0, 200).map((c, i) => <tr key={i}><th scope="row">{c}</th>{series.map((s) => <td key={s.index}>{s.values[i] ?? ""}</td>)}</tr>)}</tbody>
    </table>
  );
}

const warningText = (t: (k: string, o?: Record<string, unknown>) => string, w: Warning): string => t(`charts.warn.${w.code}`, { count: w.n ?? 0, n: w.n, from: w.from, to: w.to });

/** El lienzo de la gráfica: SVG con tooltip, leyenda, teclado y la tabla de datos como alternativa (RF-5, RF-8). */
export function ChartCanvas({ spec, dataset, width, fmt, desc, hidden, onToggle, showTable, readOnly }: { spec: ChartSpec; dataset: Dataset; width: number; fmt: Formatter; desc: string; hidden: ReadonlySet<number>; onToggle: (index: number) => void; showTable: boolean; readOnly?: boolean }) {
  const { t } = useTranslation();
  const [hover, setHover] = useState<Hover | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const figure = useRef<HTMLElement>(null);
  // En pantallas estrechas la leyenda pasa abajo (CL-9).
  const effective = useMemo(() => (width < 420 && (spec.style.legend === "left" || spec.style.legend === "right") ? { ...spec, style: { ...spec.style, legend: "bottom" as const } } : spec), [spec, width]);
  const scene = useMemo(() => buildScene(effective, dataset, Math.max(120, width), fmt, hidden), [effective, dataset, width, fmt, hidden]);
  const items = useMemo(() => datumShapes(scene), [scene]);
  const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animate = !reduced && Math.max(items.length, dataset.categories.length, dataset.points.length) <= 1000;

  const tip: Hover | null = hover ?? (active !== null && items[active]?.datum ? { datum: items[active]!.datum!, ...center(items[active]!) } : null);
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (items.length === 0) return;
    const next: Record<string, (a: number | null) => number> = {
      ArrowRight: (a) => Math.min(items.length - 1, (a ?? -1) + 1), ArrowDown: (a) => Math.min(items.length - 1, (a ?? -1) + 1),
      ArrowLeft: (a) => Math.max(0, (a ?? items.length) - 1), ArrowUp: (a) => Math.max(0, (a ?? items.length) - 1),
      Home: () => 0, End: () => items.length - 1,
    };
    const f = next[e.key];
    if (f) { e.preventDefault(); setActive((a) => f(a)); setHover(null); }
    else if (e.key === "Escape") { setActive(null); setHover(null); }
  };

  const needs = scene.needs;
  return (
    <figure ref={figure} className="relative m-0 w-full [&_[data-datum]]:transition-opacity [&_[data-datum]]:duration-[var(--motion-exit)] [&_[data-active=true]]:stroke-[var(--c-text)] [&_[data-active=true]]:[stroke-width:2.5]" data-readonly={readOnly || undefined}>
      {needs ? (
        <div role="status" className="rounded-[var(--radius-base)] border border-dashed p-6 text-center text-[var(--c-text-muted)]" style={{ minHeight: Math.min(spec.style.height, 200) }}>{t(`charts.needs.${needs}`)}</div>
      ) : (
        <ChartSvg role="img" aria-label={desc} tabIndex={0} width={scene.w} height={scene.h} viewBox={`0 0 ${scene.w} ${scene.h}`} className={cx("block h-auto w-full max-w-full", animate && "vn-chart-anim")} onKeyDown={onKey} onBlur={() => setActive(null)}>
          <SceneSvg scene={scene} animate={animate} interact={{ onHover: setHover, active }} />
        </ChartSvg>
      )}
      {!needs && scene.shapes.filter((x): x is Extract<Shape, { k: "legend" }> => x.k === "legend").map((l) => (
        <PlainButton key={l.index} className="absolute inline-flex h-5 cursor-pointer items-center gap-1.5 whitespace-nowrap border-0 bg-transparent px-0.5 text-[length:var(--text-note-size)] text-[var(--c-text)]" aria-pressed={!l.hidden} aria-label={l.name} style={{ left: l.x, top: l.y }} onClick={() => onToggle(l.index)}>
          <span className="h-3 w-3 rounded-[var(--radius-xs)] border" aria-hidden="true" style={{ background: l.hidden ? "transparent" : l.color, borderColor: l.color }} />
          <span aria-hidden="true" className={l.hidden ? "line-through" : undefined}>{l.name}</span>
        </PlainButton>
      ))}
      {tip && <div role="tooltip" className="pointer-events-none absolute z-[var(--z-sticky)] max-w-64 rounded-[var(--radius-md)] bg-[var(--c-text)] px-[var(--space-2)] py-[var(--space-1)] text-[length:var(--text-note-size)] text-[var(--c-card)] shadow-[var(--elevation-2)]" style={{ left: Math.min(Math.max(0, tip.x + 10), Math.max(0, scene.w - 140)), top: Math.max(0, tip.y - 34) }}>{label(tip.datum)}</div>}
      <div className="sr-only" role="status" aria-live="polite">{active !== null && items[active]?.datum ? label(items[active]!.datum!) : ""}</div>
      {scene.warnings.length > 0 && <ul className="mt-1 list-none p-0 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{scene.warnings.map((w, i) => <li key={i} role="note">{warningText(t as never, w)}</li>)}</ul>}
      {showTable && <div className="mt-2 max-h-64 overflow-auto"><ChartTable spec={effective} dataset={dataset} /></div>}
    </figure>
  );
}
