import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Property } from "@vnote/modules/content";
import { Button, InlineAlert, Select, TextField } from "@vnote/shared/design";
import type { SourceIssue } from "../application/resolveSource";
import { filterOpsFor, filterValue } from "../domain/filterOps";
import { AGG_FUNCTIONS, type ChartSource, type ChartSpec } from "../domain/spec";
import { toOwnData } from "../domain/updateSpec";
import type { ChartDatabase } from "../ports/chartDataSource";
import { useCharts } from "./ChartsContext";

type Cond = { type: "condition"; property: string; op: string; value?: unknown };

/** Enlace a una base de datos: columnas, agregación, agrupación y filtro (RF-4). Sin `ChartsProvider.source` no aparece (D-10). */
export function DataSourcePanel({ spec, issue, onChange }: { spec: ChartSpec; issue: SourceIssue | null; onChange: (next: ChartSpec) => void }) {
  const { t } = useTranslation();
  const { source: svc } = useCharts();
  const [dbs, setDbs] = useState<ChartDatabase[]>([]);
  const [props, setProps] = useState<Property[]>([]);
  const [filterText, setFilterText] = useState("");
  const src = spec.source;
  useEffect(() => { void svc?.list().then(setDbs); }, [svc]);
  useEffect(() => { if (!svc || !src) { setProps([]); return; } let on = true; void svc.load(src.databaseId).then((d) => on && setProps(d?.properties ?? [])); return () => { on = false; }; }, [svc, src?.databaseId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!svc) return null;

  const set = (patch: Partial<ChartSource>) => src && onChange({ ...spec, source: { ...src, ...patch } });
  const link = (id: string) => onChange({ ...spec, source: { databaseId: id, x: "title", y: "count", fn: "count" } });
  const propOpts = [{ value: "title", label: t("charts.source.title_col") }, ...props.filter((p) => p.type !== "files").map((p) => ({ value: p.id, label: p.name }))];
  const cond = src?.filter && src.filter.type === "condition" ? (src.filter as Cond) : null;
  const condProp = props.find((p) => p.id === cond?.property);
  const ops = condProp ? filterOpsFor(condProp.type) : cond?.property === "title" ? filterOpsFor("title") : [];
  const setCond = (property: string, op: string, text: string) => {
    if (!src) return;
    if (property === "") { const { filter: _f, ...rest } = src; onChange({ ...spec, source: rest }); return; }
    const type = props.find((p) => p.id === property)?.type ?? "title";
    const kind = (filterOpsFor(type).find((o) => o.op === op) ?? filterOpsFor(type)[0])?.kind;
    const v = kind ? filterValue(kind, text) : undefined;
    const opName = filterOpsFor(type).find((o) => o.op === op)?.op ?? filterOpsFor(type)[0]?.op ?? "is";
    onChange({ ...spec, source: { ...src, filter: { type: "condition", property, op: opName, ...(v !== undefined ? { value: v } : {}) } } });
  };

  return (
    <section aria-label={t("charts.source.title")} className="flex flex-col gap-2 rounded-[var(--radius-base)] border border-[var(--c-border)] p-2">
      <h3 className="font-semibold">{t("charts.source.title")}</h3>
      {dbs.length === 0 && !src && <p className="text-[var(--c-text-muted)]">{t("charts.source.noDatabases")}</p>}
      {issue && <InlineAlert tone="warning">{t(`charts.source.${issue}`)}</InlineAlert>}
      <Select label={t("charts.source.database")} value={src?.databaseId ?? ""} onChange={(v) => (v === "" ? onChange(toOwnData(spec)) : link(v))} options={[{ value: "", label: t("charts.source.none") }, ...dbs.map((d) => ({ value: d.id, label: d.name || t("charts.untitled") }))]} />
      {src && (
        <>
          <Select label={t("charts.source.x")} value={src.x} onChange={(v) => set({ x: v })} options={propOpts} />
          <Select label={t("charts.source.y")} value={src.y} onChange={(v) => set({ y: v, ...(v === "count" ? { fn: "count" as const } : src.fn === "count" ? { fn: "sum" as const } : {}) })} options={[{ value: "count", label: t("charts.source.count") }, ...propOpts.filter((o) => o.value !== "title")]} />
          {src.y !== "count" && <Select label={t("charts.source.fn")} value={src.fn} onChange={(v) => set({ fn: v as ChartSource["fn"] })} options={AGG_FUNCTIONS.filter((f) => f !== "count").map((f) => ({ value: f, label: t(`charts.source.fn_${f}`) }))} />}
          <Select label={t("charts.source.group")} value={src.group ?? ""} onChange={(v) => { if (v === "") { const { group: _g, ...rest } = src; onChange({ ...spec, source: rest }); } else set({ group: v }); }} options={[{ value: "", label: t("charts.source.noGroup") }, ...propOpts]} />
          <Select label={t("charts.source.filterProp")} value={cond?.property ?? ""} onChange={(v) => { setFilterText(""); setCond(v, "", ""); }} options={[{ value: "", label: t("charts.source.noFilter") }, ...propOpts]} />
          {cond && ops.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <Select label={t("charts.source.filter")} value={cond.op} onChange={(v) => setCond(cond.property, v, filterText)} options={ops.map((o) => ({ value: o.op, label: t(`charts.source.op.${o.op}`) }))} />
              <TextField label={t("charts.source.filterValue")} value={filterText || (cond.value === undefined ? "" : String(cond.value))} onChange={(v) => { setFilterText(v); setCond(cond.property, cond.op, v); }} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onChange(toOwnData(spec))}>{t("charts.source.toOwn")}</Button>
          </div>
        </>
      )}
    </section>
  );
}
