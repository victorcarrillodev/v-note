import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ChartSvg, PlainButton } from "@vnote/shared/design";
import { buildScene } from "../domain/buildScene";
import { FAMILIES, typesOf } from "../domain/chartTypes";
import { buildDataset } from "../domain/dataset";
import { makeFormatter } from "../domain/format";
import { sampleSpec } from "../domain/samples";
import type { ChartType } from "../domain/spec";
import { SceneSvg } from "./ChartCanvas";

const fmt = makeFormatter("es");

/** Miniatura de un tipo, dibujada con el mismo motor y sus datos de ejemplo. */
function Thumb({ type }: { type: ChartType }) {
  const scene = useMemo(() => {
    const s = sampleSpec(type);
    const spec = { ...s, style: { ...s.style, legend: "none" as const, grid: false, height: 64, title: "", subtitle: "", xTitle: "", yTitle: "", labels: false } };
    return buildScene(spec, buildDataset(spec), 96, fmt);
  }, [type]);
  return <ChartSvg aria-hidden="true" width="96" height="64" viewBox="0 0 96 64"><SceneSvg scene={scene} /></ChartSvg>;
}

/** Galería de tipos por familias con miniaturas (RF-1.2, RF-2.1). */
export function TypeGallery({ value, onPick }: { value: ChartType | null; onPick: (t: ChartType) => void }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t("charts.gallery.label")} className="flex flex-col gap-3">
      {FAMILIES.map((f) => (
        <section key={f} aria-label={t(`charts.families.${f}`)}>
          <h3 className="mb-1 text-[length:var(--text-note-size)] font-semibold text-[var(--c-text-muted)]">{t(`charts.families.${f}`)}</h3>
          <div className="grid grid-cols-2 gap-2">
            {typesOf(f).map((type) => (
              <PlainButton key={type} aria-pressed={value === type} data-chart-type={type}
                onClick={() => onPick(type)} className={`flex flex-col items-center gap-1 rounded-[var(--radius-base)] border p-1 text-[length:var(--text-note-size)] hover:bg-[var(--c-raised)] ${value === type ? "border-[var(--c-accent)] bg-[var(--c-raised)]" : "border-[var(--c-border)]"}`}>
                <Thumb type={type} />
                <span>{t(`charts.types.${type}`)}</span>
              </PlainButton>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
