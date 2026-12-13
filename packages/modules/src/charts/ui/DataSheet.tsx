import { useState, type ClipboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, Select } from "@vnote/shared/design";
import { previewCsv, tableFromPreview, type CsvPreview } from "../application/importCsv";
import { cellFromText, addColumn, addRow, parsePaste, pasteInto, removeColumn, removeRow, setCell, setHeader } from "../domain/table";
import { checkLimits, type ChartSpec, type Table } from "../domain/spec";
import { withTable } from "../domain/updateSpec";

const INPUT = "h-7 w-full min-w-[4.5rem] rounded border border-transparent bg-transparent px-1 text-[length:var(--text-ui-small-size)] text-[var(--c-text)] hover:border-[var(--c-border)] focus:border-[var(--c-accent)] focus:outline-none";

const readText = (f: Blob): Promise<string> => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result ?? "")); r.onerror = () => fail(r.error); r.readAsText(f); });

/** Hoja de datos editable: celdas, encabezados, pegado desde hojas de cálculo e importación de CSV (RF-3). Cada edición actualiza la gráfica al instante. */
export function DataSheet({ spec, onChange, readOnly }: { spec: ChartSpec; onChange: (next: ChartSpec) => void; readOnly?: boolean }) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [csv, setCsv] = useState<{ p: CsvPreview; header: boolean } | null>(null);
  const table = spec.table;
  const commit = (next: Table) => {
    const issue = checkLimits(next, spec.mapping);
    if (issue) { setError(t("charts.data.limit", { what: t(`charts.data.limit${issue}`) })); return; }
    const s = withTable(spec, next);
    if (s) { setError(null); onChange(s); }
  };
  const onPaste = (e: ClipboardEvent, r: number, c: number) => {
    const text = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(text)) return;
    e.preventDefault();
    commit(pasteInto(table, r, c, parsePaste(text)));
  };
  const toggleY = (c: number, on: boolean) => onChange({ ...spec, mapping: { ...spec.mapping, y: on ? [...spec.mapping.y, c].sort((a, b) => a - b) : spec.mapping.y.filter((x) => x !== c) } });
  const colOptions = [{ value: "", label: t("charts.data.none") }, ...table.columns.map((n, i) => ({ value: String(i), label: n }))];
  const pick = (key: "x" | "size" | "group") => (v: string) => { const { [key]: _drop, ...rest } = spec.mapping; onChange({ ...spec, mapping: v === "" ? rest : { ...rest, [key]: Number(v) } }); };
  const onFile = async (f: File | undefined) => { if (f) setCsv({ p: previewCsv(await readText(f)), header: true }); };
  const csvOk = csv?.p.ok ? csv.p : null;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("charts.data.pasteHint")}</p>
      {error && <p role="alert" className="text-[var(--c-danger)]">{error}</p>}
      <div className="max-h-72 overflow-auto rounded border border-[var(--c-border)]">
        <table aria-label={t("charts.data.sheet")} className="w-full border-collapse">
          <thead>
            <tr>
              <th aria-hidden="true" className="w-6" />
              {table.columns.map((name, c) => (
                <th key={c} scope="col" className="border-b border-[var(--c-border)] p-0 text-left">
                  <div className="flex items-center">
                    <input className={`${INPUT} font-semibold`} aria-label={t("charts.data.header", { n: c + 1 })} value={name} disabled={readOnly} onChange={(e) => commit(setHeader(table, c, e.target.value))} />
                    {!readOnly && table.columns.length > 1 && <button type="button" aria-label={t("charts.data.removeColumn", { name })} className="px-1 text-[var(--c-text-muted)]" onClick={() => commit(removeColumn(table, c))}>×</button>}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r}>
                <th scope="row" className="px-1 text-[length:var(--text-note-size)] font-normal text-[var(--c-text-muted)]">{r + 1}</th>
                {row.map((cell, c) => {
                  const k = `${r}:${c}`;
                  return (
                    <td key={c} className="p-0">
                      <input className={INPUT} aria-label={t("charts.data.cell", { row: r + 1, column: table.columns[c] ?? "" })} disabled={readOnly}
                        value={drafts[k] ?? (cell === null ? "" : String(cell))}
                        onChange={(e) => { setDrafts((d) => ({ ...d, [k]: e.target.value })); commit(setCell(table, r, c, cellFromText(e.target.value))); }}
                        onBlur={() => setDrafts((d) => { const { [k]: _x, ...rest } = d; return rest; })}
                        onPaste={(e) => onPaste(e, r, c)} />
                    </td>
                  );
                })}
                <td className="p-0">{!readOnly && <button type="button" aria-label={t("charts.data.removeRow", { n: r + 1 })} className="px-1 text-[var(--c-text-muted)]" onClick={() => commit(removeRow(table, r))}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => commit(addRow(table))}>{t("charts.data.addRow")}</Button>
          <Button size="sm" onClick={() => commit(addColumn(table))}>{t("charts.data.addColumn")}</Button>
          <label className="inline-flex h-7 cursor-pointer items-center rounded bg-[var(--c-raised)] px-3 text-[length:var(--text-ui-small-size)] hover:bg-[var(--c-border)]">
            {t("charts.data.importCsv")}
            <input type="file" accept=".csv,.tsv,.txt,text/csv" className="vn-chart-sr" aria-label={t("charts.data.importCsv")} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
      )}
      {csv && (
        <section aria-label={t("charts.data.csvPreview")} className="rounded border border-[var(--c-border)] p-2">
          {csv.p.ok ? (
            <>
              <table className="vn-chart-table"><tbody>{csv.p.grid.slice(0, 5).map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
              <Checkbox label={t("charts.data.csvHeader")} checked={csv.header} onChange={(v) => setCsv({ ...csv, header: v })} />
            </>
          ) : <p role="alert" className="text-[var(--c-danger)]">{t(`charts.data.csv${csv.p.reason}`)}</p>}
          <div className="mt-2 flex gap-2">
            {csvOk && <Button size="sm" variant="primary" onClick={() => { commit(tableFromPreview(csvOk, csv.header)); setCsv(null); }}>{t("charts.data.csvLoad")}</Button>}
            <Button size="sm" onClick={() => setCsv(null)}>{t("charts.data.csvCancel")}</Button>
          </div>
        </section>
      )}
      <fieldset className="flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 font-semibold">{t("charts.data.mapping")}</legend>
        <Select label={t("charts.data.x")} value={spec.mapping.x === undefined ? "" : String(spec.mapping.x)} onChange={pick("x")} options={colOptions} />
        <div role="group" aria-label={t("charts.data.y")} className="flex flex-col gap-1">
          <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("charts.data.y")}</span>
          {table.columns.map((n, c) => <Checkbox key={c} label={n} checked={spec.mapping.y.includes(c)} onChange={(v) => toggleY(c, v)} disabled={readOnly ?? false} />)}
        </div>
        {spec.type === "bubble" && <Select label={t("charts.data.size")} value={spec.mapping.size === undefined ? "" : String(spec.mapping.size)} onChange={pick("size")} options={colOptions} />}
        <Select label={t("charts.data.group")} value={spec.mapping.group === undefined ? "" : String(spec.mapping.group)} onChange={pick("group")} options={colOptions} />
      </fieldset>
    </div>
  );
}
