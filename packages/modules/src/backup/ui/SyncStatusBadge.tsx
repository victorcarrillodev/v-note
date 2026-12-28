import { useTranslation } from "react-i18next";
import { Button, Icon, Tooltip, cx, type IconName } from "@vnote/shared/design";
import type { UnifiedBackupState, UnifiedBackupStatus } from "../application/unifiedBackupController";

type StateMeta = {
  icon: IconName;
  spin?: boolean;
  toneClass: string;
  labelKey: string;
  defaultLabel: string;
};

const STATE_META: Record<UnifiedBackupState, StateMeta> = {
  disconnected: {
    icon: "info",
    toneClass: "text-[var(--c-text-muted)] border-[var(--c-border)] bg-[var(--c-card)]",
    labelKey: "sync.status.disconnected",
    defaultLabel: "Sin destino",
  },
  idle: {
    icon: "backup",
    toneClass: "text-[var(--c-text-muted)] border-[var(--c-border)] bg-[var(--c-card)]",
    labelKey: "sync.status.idle",
    defaultLabel: "Listo",
  },
  syncing: {
    icon: "loading",
    spin: true,
    toneClass: "text-[var(--c-accent)] border-[var(--c-accent)]/40 bg-[var(--c-accent)]/10",
    labelKey: "sync.status.syncing",
    defaultLabel: "Sincronizando…",
  },
  ok: {
    icon: "success",
    toneClass: "text-[var(--c-text)] border-[var(--c-border)] bg-[var(--c-card)]",
    labelKey: "sync.status.ok",
    defaultLabel: "Sincronizado",
  },
  offline_pending: {
    icon: "time",
    toneClass: "text-[var(--c-text-muted)] border-[var(--c-border)] bg-[var(--c-card)]",
    labelKey: "sync.status.offline_pending",
    defaultLabel: "Pendiente sin conexión",
  },
  conflict: {
    icon: "warning",
    toneClass: "text-[var(--c-warning)] border-[var(--c-warning)]/40 bg-[var(--c-warning)]/10",
    labelKey: "sync.status.conflict",
    defaultLabel: "Con conflictos",
  },
  retrying: {
    icon: "restore",
    toneClass: "text-[var(--c-warning)] border-[var(--c-warning)]/40 bg-[var(--c-warning)]/10",
    labelKey: "sync.status.retrying",
    defaultLabel: "Reintentando…",
  },
  paused_auth: {
    icon: "lock",
    toneClass: "text-[var(--c-warning)] border-[var(--c-warning)]/40 bg-[var(--c-warning)]/10",
    labelKey: "sync.status.paused_auth",
    defaultLabel: "Sesión caducada",
  },
  paused_quota: {
    icon: "warning",
    toneClass: "text-[var(--c-danger)] border-[var(--c-danger)]/40 bg-[var(--c-danger)]/10",
    labelKey: "sync.status.paused_quota",
    defaultLabel: "Espacio lleno",
  },
  paused_version: {
    icon: "warning",
    toneClass: "text-[var(--c-danger)] border-[var(--c-danger)]/40 bg-[var(--c-danger)]/10",
    labelKey: "sync.status.paused_version",
    defaultLabel: "Requiere actualizar",
  },
  error: {
    icon: "error",
    toneClass: "text-[var(--c-danger)] border-[var(--c-danger)]/40 bg-[var(--c-danger)]/10",
    labelKey: "sync.status.error",
    defaultLabel: "Error de sincronización",
  },
};

export type SyncStatusBadgeProps = {
  status: UnifiedBackupStatus;
  onSyncNow?: (() => void) | undefined;
  onReconnect?: (() => void) | undefined;
  onOpenConflicts?: (() => void) | undefined;
  onOpenSettings?: (() => void) | undefined;
  className?: string;
};

/**
 * Insignia de estado de sincronización (siempre icono + texto para accesibilidad, RF-3.6, RNF-6)
 * con acción contextual según el estado vigente.
 */
export function SyncStatusBadge({
  status,
  onSyncNow,
  onReconnect,
  onOpenConflicts,
  onOpenSettings,
  className,
}: SyncStatusBadgeProps) {
  const { t } = useTranslation();
  const meta = STATE_META[status.state];
  const label = t(meta.labelKey, { defaultValue: meta.defaultLabel });

  let action: { label: string; onClick: () => void } | null = null;
  if (status.state === "paused_auth" && (onReconnect || onOpenSettings)) {
    action = {
      label: t("sync.status.reconnect", { defaultValue: "Reconectar" }),
      onClick: onReconnect ?? onOpenSettings!,
    };
  } else if (
    status.state === "conflict" &&
    onOpenConflicts &&
    (status.pendingConflicts === undefined || status.pendingConflicts.length > 0)
  ) {
    action = {
      label: t("sync.status.viewConflicts", { defaultValue: "Ver conflictos" }),
      onClick: onOpenConflicts,
    };
  } else if (status.state === "paused_version" && onOpenSettings) {
    action = {
      label: t("sync.status.updateApp", { defaultValue: "Actualizar app" }),
      onClick: onOpenSettings,
    };
  } else if (
    onSyncNow &&
    (status.state === "idle" ||
      status.state === "ok" ||
      status.state === "offline_pending" ||
      status.state === "retrying" ||
      status.state === "error")
  ) {
    action = {
      label: t("sync.status.syncNow", { defaultValue: "Sincronizar ahora" }),
      onClick: onSyncNow,
    };
  }

  return (
    <div className={cx("inline-flex flex-wrap items-center gap-2", className)}>
      <Tooltip label={status.message ?? label}><span
        role="status"
        aria-live="polite"
        className={cx(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[length:var(--text-ui-small-size)] font-medium",
          meta.toneClass,
        )}
      >
        <Icon name={meta.icon} size={14} className={meta.spin ? "animate-spin" : undefined} />
        <span>{label}</span>
      </span></Tooltip>
      {action && (
        <Button size="sm" variant="ghost" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
