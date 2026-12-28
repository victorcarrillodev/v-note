import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Chip, ConfirmDialog, EmptyState, Icon, InlineAlert, PlainButton, SidePanel, Skeleton, cx } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";
import type { SnapshotInfo } from "../domain/snapshots";
import type { VersionsUiPort } from "../ports/versionsUi";

/** Panel de versiones de una página (spec 015 RF-14/15; spec 018 RF-103): lista con fecha y origen, vista previa y restaurar. */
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

  const selectedSnap = list?.find((s) => s.id === selected) ?? null;

  return (
    <SidePanel open={open} onClose={onClose} title={t("versions.title")} closeLabel={t("pageOptions.close")}>
      {error && <InlineAlert tone="error" onDismiss={() => setError(null)}>{error}</InlineAlert>}
      {list === null && (
        <div role="status" aria-busy="true" aria-label={t("versions.loading")} data-versions-loading className="flex flex-col gap-2">
          <Skeleton height={32} />
          <Skeleton height={32} />
          <Skeleton height={32} />
        </div>
      )}
      {list && list.length === 0 && <EmptyState title={t("versions.empty")} description={t("versions.emptyHint")} />}
      {list && list.length > 0 && (
        <div className="flex flex-col gap-4">
          <div role="list" aria-label={t("versions.list")} className="flex flex-col gap-1">
            {list.map((s) => {
              const isSelected = s.id === selected;
              const originLabel =
                s.sourceKind === "conflict_resolution"
                  ? t("versions.originConflict")
                  : s.sourceKind === "sync_merge"
                    ? t("versions.originMerge")
                    : null;
              return (
                <div role="listitem" key={s.id} data-version={s.id}>
                  <PlainButton
                    data-row=""
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => setSelected(s.id)}
                    className={cx(
                      "flex w-full flex-col items-start gap-1 rounded-[var(--radius-base)] border-l-2 px-2 py-2 text-left text-[length:var(--text-ui-small-size)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)]",
                      isSelected ? "border-[var(--c-accent)] bg-[var(--c-raised)] font-medium" : "border-transparent",
                    )}
                  >
                    {s.sourceDeviceName ? (
                      <>
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="truncate text-[var(--c-text)]">{t("versions.fromDevice", { device: s.sourceDeviceName })}</span>
                          {originLabel && <Chip tone="info">{originLabel}</Chip>}
                        </span>
                        <span className="tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{fmt(s.createdAt)}</span>
                      </>
                    ) : (
                      <span className="tabular-nums text-[var(--c-text)]">{fmt(s.createdAt)}</span>
                    )}
                  </PlainButton>
                </div>
              );
            })}
          </div>
          {!selected && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("versions.choose")}</p>}
          {selected && (
            <section aria-label={t("versions.preview")} className="flex flex-col gap-2">
              <h3 className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text-muted)]">{t("versions.preview")}</h3>
              {selectedSnap?.sourceDeviceName && (
                <p data-version-origin className="flex items-center gap-2 tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                  <Icon name="backup" size={14} />
                  <span>{t("versions.fromDeviceAt", { device: selectedSnap.sourceDeviceName, date: fmt(selectedSnap.createdAt) })}</span>
                </p>
              )}
              {/* shortcut: la vista previa es texto plano (sin formato, imágenes, tablas ni diagramas); si hace falta fidelidad, montar un editor BlockNote de solo lectura sobre el Y.Doc de la versión. */}
              {preview === null ? (
                <div data-version-preview aria-busy="true" className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] p-3">
                  <Skeleton height={16} />
                  <Skeleton height={16} />
                  <Skeleton height={16} width={160} />
                </div>
              ) : (
                <p data-version-preview className="whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--c-border)] p-3 text-[length:var(--text-note-size)] text-[var(--c-text)]">
                  {preview || t("versions.previewEmpty")}
                </p>
              )}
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
