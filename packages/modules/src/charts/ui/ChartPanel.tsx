import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SidePanel, Tabs } from "@vnote/shared/design";
import type { SourceIssue } from "../application/resolveSource";
import type { Dataset } from "../domain/dataset";
import { sampleSpec } from "../domain/samples";
import type { ChartSpec, ChartType } from "../domain/spec";
import { changeType } from "../domain/updateSpec";
import { DataSheet } from "./DataSheet";
import { DataSourcePanel } from "./DataSourcePanel";
import { StylePanel } from "./StylePanel";
import { TypeGallery } from "./TypeGallery";

type Tab = "type" | "data" | "style";

/** Panel lateral de edición con vista previa en vivo: tipo, datos y estilo (RF-1.3, RF-3.1). */
export function ChartPanel({ open, onClose, spec, dataset, issue, isNew, initialTab = "type", onChange }: { open: boolean; onClose: () => void; spec: ChartSpec; dataset: Dataset | null; issue: SourceIssue | null; isNew: boolean; initialTab?: Tab; onChange: (next: ChartSpec) => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>(initialTab);
  // En una gráfica nueva el tipo elegido trae sus datos de ejemplo; en una existente conserva los datos (RF-2.2).
  const pick = (type: ChartType) => onChange(isNew ? { ...sampleSpec(type), style: spec.style } : changeType(spec, type));
  return (
    <SidePanel open={open} onClose={onClose} title={t("charts.edit")} closeLabel={t("charts.closePanel")}>
      <Tabs label={t("charts.edit")} value={tab} onChange={(v) => setTab(v as Tab)} tabs={[{ value: "type", label: t("charts.tabs.type") }, { value: "data", label: t("charts.tabs.data") }, { value: "style", label: t("charts.tabs.style") }]} />
      <div className="mt-3">
        {tab === "type" && <TypeGallery value={spec.type} onPick={pick} />}
        {tab === "data" && (
          <div className="flex flex-col gap-3">
            <DataSourcePanel spec={spec} issue={issue} onChange={onChange} />
            <DataSheet spec={spec} onChange={onChange} readOnly={!!spec.source} />
          </div>
        )}
        {tab === "style" && <StylePanel spec={spec} dataset={dataset} onChange={onChange} />}
      </div>
    </SidePanel>
  );
}
