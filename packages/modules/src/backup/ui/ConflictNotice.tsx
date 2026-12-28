import { useTranslation } from "react-i18next";
import { Button, Icon, cx } from "@vnote/shared/design";
import type { ConflictRecord } from "../ports/syncStatePort";

export type ConflictNoticeProps = {
  conflicts: readonly ConflictRecord[];
  onOpenPage: (workspaceId: string, pageId: string) => void;
  onDismiss: (conflictId: string) => void;
  onDismissAll?: (() => void) | undefined;
  onReview?: ((conflictId?: string) => void) | undefined;
  className?: string;
};

/**
 * Aviso no intrusivo que enumera copias de conflicto pendientes para revisar, abrir o descartar (RF-106, RF-107).
 */
export function ConflictNotice({
  conflicts,
  onOpenPage,
  onDismiss,
  onDismissAll,
  onReview,
  className,
}: ConflictNoticeProps) {
  const { t } = useTranslation();

  if (conflicts.length === 0) return null;

  const title = t("sync.conflicts.bannerTitle", { defaultValue: "Copias de conflicto detectadas" });
  const countLabel = t("sync.conflicts.bannerCount", {
    count: conflicts.length,
    defaultValue: `${conflicts.length} copia(s) de conflicto pendiente(s) de revisión`,
  });

  return (
    <section
      role="region"
      aria-label={title}
      className={cx(
        "flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--c-warning)]/40 bg-[var(--c-warning)]/10 p-3 text-[var(--c-text)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="warning" size={16} className="text-[var(--c-warning)]" />
          <div className="flex flex-col">
            <span className="text-[length:var(--text-ui-size)] font-medium">{title}</span>
            <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{countLabel}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onReview && (
            <Button size="sm" variant="primary" onClick={() => onReview()}>
              {t("sync.conflicts.reviewTitle")}
            </Button>
          )}
          {onDismissAll && (
            <Button size="sm" variant="ghost" onClick={onDismissAll}>
              {t("sync.conflicts.dismissAll", { defaultValue: "Descartar todos" })}
            </Button>
          )}
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {conflicts.map((c) => {
          const when = new Date(c.conflictAt).toLocaleString();
          return (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-card)] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[length:var(--text-ui-size)] font-medium">{c.title}</p>
                <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                  {c.sourceDeviceName} · {when}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {onReview && (
                  <Button size="sm" variant="primary" onClick={() => onReview(c.id)}>
                    {t("sync.conflicts.reviewTitle")}
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => onOpenPage(c.workspaceId, c.originalPageId)}>
                  {t("sync.conflicts.openOriginal", { defaultValue: "Abrir original" })}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onOpenPage(c.workspaceId, c.conflictPageId)}>
                  {t("sync.conflicts.openConflict", { defaultValue: "Abrir copia de conflicto" })}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onDismiss(c.id)}>
                  {t("sync.conflicts.dismiss", { defaultValue: "Marcar resuelto" })}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
