import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ConfirmDialog, EmptyState, InlineAlert, ListRow, SidePanel } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";
import type { SnapshotInfo } from "../domain/snapshots";
import type { VersionsUiPort } from "../ports/versionsUi";

/** Panel de versiones de una página (spec 015, RF-14, RF-15): lista con fecha, vista previa de solo lectura y restaurar. */
export function VersionsPanel({ open, onClose, pageId, versions }: { open: boolean; onClose: () => void; pageId: string; versions: VersionsUiPort }) {
  const { t, i18n } = useTranslation();
  const toasts = useToasts();
  const [list, setList] = useState<SnapshotInfo[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fmt = (ms: number) => new Date(ms).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setList(null); setSelected(null); setPreview(null); setError(null);
    void versions.listVersions(pageId).then((l) => { if (alive) setList(l); });
    return () => { alive = false; };
  }, [open, pageId, versions]);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    setPreview(null);
    void versions.versionPreview(selected).then((p) => { if (alive) setPreview(p ?? ""); });
    return () => { alive = false; };
  }, [selected, versions]);

  const restore = async () => {
    if (!selected) return;
    const r = await versions.restoreVersion(pageId, selected);
    if (!r.ok) { setError(r.error.code === "LOCKED" ? t("versions.locked") : t("versions.failed")); return; }
    toasts.add({ key: "version-restored", tone: "success", message: t("versions.restored") });
    onClose();
  };

  return (
    <SidePanel open={open} onClose={onClose} title={t("versions.title")} closeLabel={t("pageOptions.close")}>
      {error && <InlineAlert tone="error" onDismiss={() => setError(null)}>{error}</InlineAlert>}
      {list && list.length === 0 && <EmptyState title={t("versions.empty")} description={t("versions.emptyHint")} />}
      {list && list.length > 0 && (
        <div className="flex flex-col gap-4">
          <div role="list" aria-label={t("versions.list")} className="flex flex-col">
            {list.map((s) => (
              <div role="listitem" key={s.id} data-version={s.id}>
                <ListRow selected={s.id === selected} onClick={() => setSelected(s.id)}>{fmt(s.createdAt)}</ListRow>
              </div>
            ))}
          </div>
          {!selected && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("versions.choose")}</p>}
          {selected && (
            <section aria-label={t("versions.preview")} className="flex flex-col gap-2">
              <h3 className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text-muted)]">{t("versions.preview")}</h3>
              {/* shortcut: la vista previa es texto plano (sin formato, imágenes, tablas ni diagramas); si hace falta fidelidad, montar un editor BlockNote de solo lectura sobre el Y.Doc de la versión. */}
              <p data-version-preview className="whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--c-border)] p-3 text-[length:var(--text-note-size)] text-[var(--c-text)]">
                {preview === null ? "…" : preview || t("versions.previewEmpty")}
              </p>
              <div><Button variant="primary" size="sm" onClick={() => setConfirm(true)}>{t("versions.restore")}</Button></div>
            </section>
          )}
        </div>
      )}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} tone="primary" title={t("versions.restoreTitle")} description={t("versions.restoreBody")}
        confirmLabel={t("versions.restore")} cancelLabel={t("versions.cancel")} onConfirm={() => void restore()} />
    </SidePanel>
  );
}
