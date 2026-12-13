import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { InitialSyncStrategy } from "@vnote/modules/backup";
import { Button, ConfirmDialog, Dialog, MUTED, cx, PlainButton } from "@vnote/shared/design";

export type SyncOnboardingSummary = {
  workspaceCount: number;
  pageCount: number;
  updatedAt: number;
  deviceName?: string;
};

export type SyncOnboardingDialogProps = {
  open: boolean;
  summary: SyncOnboardingSummary;
  providerLabel: string;
  hasLocalData: boolean;
  busy?: boolean;
  onSelect: (strategy: InitialSyncStrategy) => void;
  onCancel: () => void;
};

const OPTION_CARD =
  "flex w-full flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-4 py-3 text-left transition-colors hover:border-[var(--c-accent)] hover:bg-[var(--c-raised)] disabled:pointer-events-none disabled:opacity-50";

/**
 * Diálogo de incorporación inicial al conectar un destino que ya contiene respaldo remoto.
 * Nunca sobrescribe datos a ciegas; pide confirmación doble antes de sobrescribir la nube.
 */
export function SyncOnboardingDialog({
  open,
  summary,
  providerLabel,
  hasLocalData,
  busy = false,
  onSelect,
  onCancel,
}: SyncOnboardingDialogProps) {
  const { t, i18n } = useTranslation();
  const [confirmPush, setConfirmPush] = useState(false);

  const formattedDate = new Date(summary.updatedAt).toLocaleString(i18n.language);
  const summaryText = t("sync.onboarding.summary", {
    workspaces: summary.workspaceCount,
    pages: summary.pageCount,
    date: formattedDate,
  });

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !confirmPush) onCancel();
        }}
        title={t("sync.onboarding.title")}
        description={summaryText}
        footer={
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            {t("sync.onboarding.cancel")}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2 text-[length:var(--text-ui-small-size)]">
            <span className="font-medium text-[var(--c-text)]">
              {t("sync.onboarding.provider", { provider: providerLabel })}
            </span>
            {summary.deviceName && (
              <span className={MUTED}>
                {t("sync.onboarding.fromDevice", { device: summary.deviceName })}
              </span>
            )}
          </div>

          {!hasLocalData ? (
            <div className="flex flex-col gap-2">
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => onSelect("pull_replace")}
              >
                {t("sync.onboarding.pullMain")}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => onSelect("start_fresh")}
              >
                {t("sync.onboarding.startFresh")}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <PlainButton
                                disabled={busy}
                className={cx(OPTION_CARD, "border-[var(--c-accent)]")}
                onClick={() => onSelect("merge")}
              >
                <span className="font-semibold text-[var(--c-text)]">
                  {t("sync.onboarding.merge")}
                </span>
                <span className={MUTED}>{t("sync.onboarding.mergeDesc")}</span>
              </PlainButton>

              <PlainButton
                                disabled={busy}
                className={OPTION_CARD}
                onClick={() => onSelect("pull_replace")}
              >
                <span className="font-semibold text-[var(--c-text)]">
                  {t("sync.onboarding.pullReplace")}
                </span>
                <span className={MUTED}>{t("sync.onboarding.pullReplaceDesc")}</span>
              </PlainButton>

              <PlainButton
                                disabled={busy}
                className={cx(OPTION_CARD, "hover:border-[var(--c-danger)]")}
                onClick={() => setConfirmPush(true)}
              >
                <span className="font-semibold text-[var(--c-danger)]">
                  {t("sync.onboarding.pushOverwrite")}
                </span>
                <span className={MUTED}>{t("sync.onboarding.pushOverwriteDesc")}</span>
              </PlainButton>
            </div>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmPush}
        onOpenChange={setConfirmPush}
        title={t("sync.onboarding.pushConfirmTitle")}
        description={t("sync.onboarding.pushConfirmBody")}
        confirmLabel={t("sync.onboarding.pushConfirmAction")}
        cancelLabel={t("sync.onboarding.cancel")}
        tone="danger"
        onConfirm={() => {
          setConfirmPush(false);
          onSelect("push_overwrite");
        }}
      />
    </>
  );
}
