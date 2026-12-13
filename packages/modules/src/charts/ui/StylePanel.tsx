import { useTranslation } from "react-i18next";
import { Checkbox, Select, TextArea, TextField } from "@vnote/shared/design";
import type { Dataset } from "../domain/dataset";
import { PALETTES, LEGEND_POSITIONS, type ChartSpec, type ChartStyle } from "../domain/spec";
import { legendItems } from "../domain/buildScene";
import { PALETTE_COLORS } from "../domain/palette";

const numOrUndef = (s: string): number | undefined => { const n = Number(s.replace(",", ".")); return s.trim() !== "" && Number.isFinite(n) ? n : undefined; };

/** Estilo esencial: título, leyenda, etiquetas, cuadrícula, ejes, paleta y colores por serie (RF-6). */
export function StylePanel({ spec, dataset, onChange }: { spec: ChartSpec; dataset: Dataset | null; onChange: (next: ChartSpec) => void }) {
  const { t } = useTranslation();
  const st = spec.style;
  const set = (patch: Partial<ChartStyle>) => onChange({ ...spec, style: { ...st, ...patch } });
  const unset = (key: "min" | "max", v: string) => { const { [key]: _d, ...rest } = st; const n = numOrUndef(v); onChange({ ...spec, style: n === undefined ? rest : { ...rest, [key]: n } }); };
  const items = dataset ? legendItems({ ...spec, style: { ...st, legend: "bottom" } }, dataset, new Set()) : [];
  const radar = spec.type === "radar";
  return (
    <div className="flex flex-col gap-3">
      <TextField label={t("charts.style.title")} value={st.title} onChange={(v) => set({ title: v })} />
      <TextField label={t("charts.style.subtitle")} value={st.subtitle} onChange={(v) => set({ subtitle: v })} />
      <Select label={t("charts.style.legend")} value={st.legend} onChange={(v) => set({ legend: v as ChartStyle["legend"] })} options={LEGEND_POSITIONS.map((p) => ({ value: p, label: t(`charts.style.legend${p[0]!.toUpperCase()}${p.slice(1)}`) }))} />
      <Checkbox label={t("charts.style.labels")} checked={st.labels} onChange={(v) => set({ labels: v })} />
      <Checkbox label={t("charts.style.grid")} checked={st.grid} onChange={(v) => set({ grid: v })} />
      {radar && <Checkbox label={t("charts.style.fill")} checked={st.fill} onChange={(v) => set({ fill: v })} />}
      <TextField label={t("charts.style.xTitle")} value={st.xTitle} onChange={(v) => set({ xTitle: v })} />
      <TextField label={t("charts.style.yTitle")} value={st.yTitle} onChange={(v) => set({ yTitle: v })} />
      <Select label={t("charts.style.scale")} value={st.scale} onChange={(v) => set({ scale: v === "log" ? "log" : "linear" })} options={[{ value: "linear", label: t("charts.style.linear") }, { value: "log", label: t("charts.style.log") }]} />
      <div className="grid grid-cols-2 gap-2">
        <TextField label={t("charts.style.min")} value={st.min === undefined ? "" : String(st.min)} onChange={(v) => unset("min", v)} />
        <TextField label={t("charts.style.max")} value={st.max === undefined ? "" : String(st.max)} onChange={(v) => unset("max", v)} />
      </div>
      <Select label={t("charts.style.palette")} value={st.palette} onChange={(v) => set({ palette: v as ChartStyle["palette"] })} options={PALETTES.map((p) => ({ value: p, label: t(`charts.style.palette_${p}`) }))} />
      <div className="flex flex-wrap gap-1" aria-hidden="true">{PALETTE_COLORS[st.palette].map((c) => <span key={c} className="h-3 w-5 rounded-sm" style={{ background: c }} />)}</div>
      {items.map((it) => (
        <label key={it.index} className="flex items-center justify-between gap-2">
          <span className="truncate">{it.name}</span>
          <input type="color" aria-label={t("charts.style.colors", { name: it.name })} value={st.colors[it.name] ?? it.color} onChange={(e) => set({ colors: { ...st.colors, [it.name]: e.target.value } })} />
        </label>
      ))}
      <label className="flex flex-col gap-1 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
        {t("charts.style.height", { px: st.height })}
        <input type="range" min={160} max={900} step={10} value={st.height} onChange={(e) => set({ height: Number(e.target.value) })} />
      </label>
      <TextArea label={t("charts.style.alt")} value={spec.alt ?? ""} placeholder={t("charts.style.altHint")} onChange={(v) => { const { alt: _a, ...rest } = spec; onChange(v.trim() === "" ? rest : { ...rest, alt: v }); }} />
    </div>
  );
}
