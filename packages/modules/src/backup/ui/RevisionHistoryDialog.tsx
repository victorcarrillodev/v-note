import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { RemoteRevision } from "@vnote/modules/backup";
import { Button, Dialog, InlineAlert, MUTED, Radio, VIEW_ROW, cx } from "@vnote/shared/design";

export type RevisionHistoryDialogProps = {
  open: boolean;
  revisions: RemoteRevision[];
  loading?: boolean;
  busy?: boolean;
  onRestore: (opts: { revisionId: string; propagateToRemote: boolean }) => void;
  onClose: () => void;
};

/**
 * Selector de versiones anteriores (commits en GitHub o revisiones en Google Drive)
 * con creación automática de rollback local y elección entre propagar o pausar sincronización.
 */
export function RevisionHistoryDialog({
  open,
  revisions,
  loading = false,
  busy = false,
  onRestore,
  onClose,
}: RevisionHistoryDialogProps) {
  const { t, i18n } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(revisions[0]?.id ?? null);
  const [propagateToRemote, setPropagateToRemote] = useState(true);

  useEffect(() => {
    if (!open) return;
    setSelectedId((prev) => (prev && revisions.some((r) => r.id === prev) ? prev : (revisions[0]?.id ?? null)));
  }, [open, revisions]);

  const when = (ms: number) => new Date(ms).toLocaleString(i18n.language);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={t("sync.history.title")}
      size="m"
      tall
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("sync.history.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!selectedId || loading || busy || revisions.length === 0}
            onClick={() => {
              if (selectedId) onRestore({ revisionId: selectedId, propagateToRemote });
            }}
          >
            {t("sync.history.confirmRestore")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <InlineAlert tone="warning">{t("sync.history.rollbackNotice")}</InlineAlert>

        {loading ? (
          <p className={MUTED}>{t("sync.history.loading")}</p>
        ) : revisions.length === 0 ? (
          <p className={MUTED}>{t("sync.history.empty")}</p>
        ) : (
          <div
            role="radiogroup"
            aria-label={t("sync.history.title")}
            className="flex max-h-60 flex-col overflow-y-auto rounded-[var(--radius-md)] border border-[var(--c-border)]"
          >
            {revisions.map((rev) => (
              <label
                key={rev.id}
                className={cx(VIEW_ROW, "cursor-pointer has-[:checked]:bg-[var(--c-raised)]")}
              >
                <Radio
                  name="sync-revision"
                  checked={selectedId === rev.id}
                  onChange={() => setSelectedId(rev.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-[var(--c-text)]">
                    {rev.label}
                  </span>
                  <span className={cx(MUTED, "block truncate")}>
                    {when(rev.createdAt)}
                    {rev.deviceName ? ` · ${rev.deviceName}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-[var(--c-border)] px-3 py-2 has-[:checked]:border-[var(--c-accent)] has-[:checked]:bg-[var(--c-raised)]">
            <Radio
              name="sync-restore-mode"
              checked={propagateToRemote}
              onChange={() => setPropagateToRemote(true)}
            />
            <span className="flex flex-col">
              <span className="font-medium text-[var(--c-text)]">{t("sync.history.propagateLabel")}</span>
              <span className={MUTED}>{t("sync.history.propagateDesc")}</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-[var(--c-border)] px-3 py-2 has-[:checked]:border-[var(--c-accent)] has-[:checked]:bg-[var(--c-raised)]">
            <Radio
              name="sync-restore-mode"
              checked={!propagateToRemote}
              onChange={() => setPropagateToRemote(false)}
            />
            <span className="flex flex-col">
              <span className="font-medium text-[var(--c-text)]">{t("sync.history.pauseLabel")}</span>
              <span className={MUTED}>{t("sync.history.pauseDesc")}</span>
            </span>
          </label>
        </div>
      </div>
    </Dialog>
  );
}
