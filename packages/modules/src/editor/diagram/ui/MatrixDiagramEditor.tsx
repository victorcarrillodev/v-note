import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { coreText } from "@vnote/shared/i18n";
import { Button, Dropdown, Menu, TextField, fillFor, DIAGRAM_PALETTE_IDS } from "@vnote/shared/design";
import { DiagramShell, browserDiagramSaver } from "@vnote/modules/diagrams/ui";
import { matrixToSvg } from "@vnote/modules/export";
import {
  MATRIX_TEMPLATES, Snapshots, addCol, addItem, addRow, cellKey, deleteCol, deleteItem, deleteRow, editItem, matrixFromTemplate, parseMatrix, renameCol, renameRow,
  serializeMatrix, setCellColor, setMatrixMeta, type Matrix, type MatrixTemplate,
} from "@vnote/modules/content";
import { useDiagramCards } from "./DiagramCards";
import { BARE_FIELD } from "./panelStyles";

const CELL = "min-w-40 border border-[var(--c-border-control)] bg-[var(--c-card)] p-1.5 align-top";
const ZOOM = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/** Matriz N×M (spec 017, RF-18): plantillas rápidas (2×2, FODA, Eisenhower, comparativa) y color por cuadrante. */
export function MatrixDiagramEditor({ value, onChange, editable = true }: { value: string; onChange: (data: string) => void; editable?: boolean }) {
  const { t } = useTranslation();
  const initial = useMemo(() => { const r = value.trim() === "" ? null : parseMatrix(value); return r?.ok ? r.value : matrixFromTemplate("2x2"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useRef(new Snapshots<Matrix>(initial, serializeMatrix, 100));
  const [m, setM] = useState<Matrix>(initial);
  const lastSaved = useRef(serializeMatrix(initial));
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [zoomIx, setZoomIx] = useState(2);
  const [, bump] = useState(0);
  const cards = useDiagramCards();
  const grid = useRef<HTMLDivElement>(null);
  const [labels, setLabels] = useState<{ id: string; text: string; rect: { x: number; y: number; w: number; h: number } }[]>([]);
  // Cada elemento se tapa sobre su propio recuadro: se miden después de pintar (las tapas solo existen en el modo repaso).
  useEffect(() => {
    const root = grid.current?.getBoundingClientRect();
    if (!root) return;
    setLabels([...grid.current!.querySelectorAll<HTMLElement>("[data-item-id]")].map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.itemId!, text: m.items.find((i) => i.id === el.dataset.itemId)?.text ?? "", rect: { x: r.left - root.left, y: r.top - root.top, w: r.width, h: r.height } }; }));
  }, [m, zoomIx]);

  useEffect(() => {
    if (value === "" || value === lastSaved.current) return;
    const r = parseMatrix(value);
    if (r.ok) { history.current = new Snapshots<Matrix>(r.value, serializeMatrix, 100); setM(r.value); lastSaved.current = serializeMatrix(r.value); }
  }, [value]);
  const save = (next: Matrix) => { const text = serializeMatrix(next); lastSaved.current = text; setM(next); onChange(text); bump((n) => n + 1); };
  const commit = (next: Matrix) => { history.current.push(next); save(next); };
  const remove = (r: { ok: true; value: { matrix: Matrix; removedItems: number } } | { ok: false; error: { message: string } }) => {
    if (r.ok) { commit(r.value.matrix); setNotice(r.value.removedItems > 0 ? t("organizer.matrix.removedItems", { count: r.value.removedItems }) : null); } else setNotice(coreText(r.error.message));
  };
  const add = (row: string, col: string) => {
    const key = cellKey(row, col), text = (draft[key] ?? "").trim();
    if (text === "") return;
    const r = addItem(m, row, col, text);
    if (r.ok) { commit(r.value.matrix); setDraft((d) => ({ ...d, [key]: "" })); }
  };
  const fromTemplate = (k: MatrixTemplate) => commit({ ...matrixFromTemplate(k, (t(`organizer.matrix.templateTitles.${k}`, { returnObjects: true, defaultValue: [] }) as unknown as string[]) ?? []), ...(m.meta ? { meta: m.meta } : {}) });

  return (
    <DiagramShell
      editable={editable}
      meta={m.meta}
      onMetaChange={(patch) => commit(setMatrixMeta(m, patch))}
      history={{ canUndo: history.current.canUndo, canRedo: history.current.canRedo, undo: () => { const n = history.current.undo(); if (n) save(n); }, redo: () => { const n = history.current.redo(); if (n) save(n); } }}
      zoom={{ zoomIn: () => setZoomIx((i) => Math.min(ZOOM.length - 1, i + 1)), zoomOut: () => setZoomIx((i) => Math.max(0, i - 1)), reset: () => setZoomIx(2), fit: () => setZoomIx(2) }}
      study={{ labels, flashcards: cards }}
      exporter={{ getSvg: () => matrixToSvg(m), saver: browserDiagramSaver }}
      tools={<Menu label={t("organizer.matrix.templates")} icon="board" items={MATRIX_TEMPLATES.map((k) => ({ label: t(`organizer.matrix.template.${k}`), onSelect: () => fromTemplate(k) }))} />}
    >
      <div ref={grid} data-testid="matrix-diagram" className="h-full overflow-auto">
        <div className="origin-top-left" style={{ transform: `scale(${ZOOM[zoomIx]})`, width: "max-content" }}>
          <table className="border-collapse">
            <thead>
              <tr>
                <td className="border border-[var(--c-border-control)] bg-[var(--c-card)] p-1.5" />
                {m.cols.map((c, i) => (
                  <th key={c.id} scope="col" className={CELL}>
                    <div className={BARE_FIELD}><TextField label={t("organizer.matrix.colTitle", { n: i + 1 })} value={c.title} disabled={!editable} onChange={(v) => commit(renameCol(m, c.id, v))} /></div>
                    {editable && <Button variant="ghost" size="sm" aria-label={t("organizer.matrix.deleteCol", { n: i + 1 })} onClick={() => remove(deleteCol(m, c.id))}>✕</Button>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.rows.map((r, ri) => (
                <tr key={r.id}>
                  <th scope="row" className={CELL}>
                    <div className={BARE_FIELD}><TextField label={t("organizer.matrix.rowTitle", { n: ri + 1 })} value={r.title} disabled={!editable} onChange={(v) => commit(renameRow(m, r.id, v))} /></div>
                    {editable && <Button variant="ghost" size="sm" aria-label={t("organizer.matrix.deleteRow", { n: ri + 1 })} onClick={() => remove(deleteRow(m, r.id))}>✕</Button>}
                  </th>
                  {m.cols.map((c) => {
                    const color = m.colors?.[cellKey(r.id, c.id)];
                    return (
                      <td key={c.id} data-cell="" data-row={r.id} data-col={c.id} data-color={color} className={CELL} style={color ? { background: fillFor(color) } : undefined}>
                        {m.items.filter((i) => i.row === r.id && i.col === c.id).map((i) => (
                          <div key={i.id} data-item-id={i.id} className="mb-1 flex items-center gap-1">
                            <div className={BARE_FIELD}><TextField label={t("organizer.matrix.item", { text: i.text })} value={i.text} disabled={!editable} onChange={(v) => commit(editItem(m, i.id, v))} /></div>
                            {editable && <Button variant="ghost" size="sm" aria-label={t("organizer.matrix.deleteItem", { text: i.text })} onClick={() => commit(deleteItem(m, i.id))}>✕</Button>}
                          </div>
                        ))}
                        {editable && (
                          <>
                            <div className={BARE_FIELD} onKeyDown={(e) => { if (e.key === "Enter") add(r.id, c.id); }}>
                              <TextField label={t("organizer.matrix.newItem", { row: r.title, col: c.title })} placeholder={t("organizer.matrix.newItemPlaceholder")} value={draft[cellKey(r.id, c.id)] ?? ""} onChange={(v) => setDraft((d) => ({ ...d, [cellKey(r.id, c.id)]: v }))} />
                            </div>
                            <Dropdown aria-label={t("organizer.matrix.cellColor", { row: r.title, col: c.title })} value={color ?? ""} onChange={(ev) => commit(setCellColor(m, r.id, c.id, ev.target.value || null))}>
                              <option value="">{t("organizer.matrix.noColor")}</option>
                              {DIAGRAM_PALETTE_IDS.map((id) => <option key={id} value={`palette:${id}`}>{id}</option>)}
                            </Dropdown>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {editable && (
            <div className="flex gap-2 p-2">
              <Button onClick={() => { const r = addRow(m, ""); if (r.ok) commit(r.value); }}>{t("organizer.matrix.addRow")}</Button>
              <Button onClick={() => { const r = addCol(m, ""); if (r.ok) commit(r.value); }}>{t("organizer.matrix.addCol")}</Button>
            </div>
          )}
          {notice && <p role="status" className="mx-2 my-1">{notice}</p>}
        </div>
      </div>
    </DiagramShell>
  );
}
