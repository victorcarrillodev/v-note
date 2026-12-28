import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActionBar,
  Button,
  Chip,
  ChoiceMenu,
  CountBadge,
  EmptyState,
  FullScreenDialog,
  Icon,
  IconButton,
  InlineAlert,
  PlainButton,
  Segmented,
  Skeleton,
  Switch,
  cx,
  type IconName,
} from "@vnote/shared/design";

import type {
  ConflictComparisonData,
  ConflictDiffBlockItem,
  ConflictDiffRow,
  ConflictResolutionChoice,
  ConflictReviewItem,
} from "../domain/conflictReviewTypes";

export type {
  ConflictComparisonData,
  ConflictDiffBlockItem,
  ConflictDiffRow,
  ConflictResolutionChoice,
  ConflictReviewItem,
};

export interface ConflictReviewDialogProps {
  open: boolean;
  conflicts: readonly ConflictReviewItem[];
  initialConflictId?: string | undefined;
  loadComparison: (conflict: ConflictReviewItem) => Promise<ConflictComparisonData>;
  onResolve: (conflict: ConflictReviewItem, choice: ConflictResolutionChoice) => Promise<void>;
  onClose: () => void;
  returnFocusTo?: (() => HTMLElement | null) | undefined;
}

type NarrowViewMode = "local" | "remote" | "compare";

const DEPTH_PAD = ["", "pl-4", "pl-8", "pl-12"] as const;

const NON_TEXT_BLOCK_ICONS: Record<string, IconName> = {
  codeBlock: "code",
  image: "image",
  video: "file",
  audio: "file",
  file: "file",
  table: "database",
  databaseView: "database",
  diagram: "graph",
  mermaid: "graph",
  canvas: "graph",
  equation: "equation",
  math: "equation",
  chart: "board",
  flashcard: "flashcard",
  weblink: "link",
  callout: "tip",
  divider: "note",
};

const KNOWN_BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "bulletListItem",
  "numberedListItem",
  "checkListItem",
  "quote",
  "codeBlock",
  "image",
  "video",
  "audio",
  "file",
  "table",
  "databaseView",
  "diagram",
  "mermaid",
  "canvas",
  "equation",
  "math",
  "chart",
  "flashcard",
  "weblink",
  "callout",
  "divider",
]);

const CONFLICT_SUFFIX_RE = /\s*\((?:conflicto|conflict)\s*-[^)]*\)\s*$/i;

function cleanConflictTitle(title: string): string {
  const cleaned = title.replace(CONFLICT_SUFFIX_RE, "").trim();
  return cleaned || title;
}

function formatDateTime(ms: number, locale: string): string {
  try {
    return new Date(ms).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function DiffBlockCell({
  block,
  status,
  sideLabel,
  sideTone,
}: {
  block: ConflictDiffBlockItem | null;
  status: ConflictDiffRow["status"];
  sideLabel?: string;
  sideTone?: "info" | "warning";
}) {
  const { t } = useTranslation();

  if (!block) {
    return (
      <div className="flex flex-col gap-1.5 rounded-[var(--radius-base)] border border-dashed border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2.5 text-[var(--c-text-muted)]">
        {sideLabel && (
          <div>
            <Chip tone={sideTone ?? "neutral"}>{sideLabel}</Chip>
          </div>
        )}
        <p className="text-[length:var(--text-ui-small-size)] italic">{t("sync.conflicts.missingBlock")}</p>
      </div>
    );
  }

  const toneClass =
    status === "changed"
      ? "border border-[var(--c-border)] border-l-2 border-l-[var(--c-warning)] bg-[var(--chip-warning-bg)] text-[var(--chip-warning-fg)]"
      : status === "added"
        ? "border border-[var(--c-border)] border-l-2 border-l-[var(--c-success)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]"
        : status === "removed"
          ? "border border-[var(--c-border)] border-l-2 border-l-[var(--c-danger)] bg-[var(--chip-error-bg)] text-[var(--chip-error-fg)]"
          : "border border-[var(--c-border)] bg-[var(--c-card)] text-[var(--c-text)]";

  const statusChip =
    status === "changed" ? (
      <Chip tone="warning">
        <span className="inline-flex items-center gap-1">
          <Icon name="edit" size={14} />
          {t("sync.conflicts.statusChanged")}
        </span>
      </Chip>
    ) : status === "added" ? (
      <Chip tone="success">
        <span className="inline-flex items-center gap-1">
          <Icon name="create" size={14} />
          {t("sync.conflicts.statusAdded")}
        </span>
      </Chip>
    ) : status === "removed" ? (
      <Chip tone="error">
        <span className="inline-flex items-center gap-1">
          <Icon name="delete" size={14} />
          {t("sync.conflicts.statusRemoved")}
        </span>
      </Chip>
    ) : null;

  const nonTextIcon = NON_TEXT_BLOCK_ICONS[block.type];
  const blockTypeKey = KNOWN_BLOCK_TYPES.has(block.type) ? block.type : "unknown";
  const depthClass = DEPTH_PAD[Math.max(0, Math.min(block.depth, DEPTH_PAD.length - 1))] ?? "";
  const isMono = block.type === "codeBlock" || block.type === "equation" || block.type === "math";
  const isHeading = block.type === "heading";
  const trimmedText = block.text.trim();

  return (
    <div className={cx("flex flex-col gap-1.5 rounded-[var(--radius-base)] px-3 py-2.5", toneClass)}>
      {(sideLabel || statusChip || nonTextIcon) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {sideLabel && <Chip tone={sideTone ?? "neutral"}>{sideLabel}</Chip>}
          {statusChip}
          {nonTextIcon && (
            <span className="inline-flex items-center gap-1 text-[length:var(--text-note-size)] font-medium opacity-90">
              <Icon name={nonTextIcon} size={14} />
              <span>{t(`sync.conflicts.blockType.${blockTypeKey}`)}</span>
            </span>
          )}
        </div>
      )}
      <div className={cx("min-w-0", depthClass)}>
        {trimmedText ? (
          <p
            className={cx(
              "whitespace-pre-wrap break-words text-[length:var(--text-ui-size)]",
              isHeading && "font-semibold",
              isMono && "font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)]",
            )}
          >
            {block.text}
          </p>
        ) : !nonTextIcon ? (
          <p className="text-[length:var(--text-ui-small-size)] italic opacity-75">
            {t("sync.conflicts.emptyBlock")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function VersionHeaderCard({
  headingId,
  badgeTone,
  badgeLabel,
  deviceName,
  updatedAtLabel,
  title,
  titleDiffers,
  metadataSummary,
}: {
  headingId: string;
  badgeTone: "info" | "warning";
  badgeLabel: string;
  deviceName: string;
  updatedAtLabel: string;
  title: string;
  titleDiffers: boolean;
  metadataSummary: string | null;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={headingId}>
          <Chip tone={badgeTone}>{badgeLabel}</Chip>
        </span>
        <span className="tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
          {updatedAtLabel}
        </span>
      </div>
      <p className="truncate text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">
        {deviceName}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 break-words text-[length:var(--text-component-size)] font-semibold text-[var(--c-text)]">
          {title}
        </h3>
        {titleDiffers && <Chip tone="warning">{t("sync.conflicts.titleChanged")}</Chip>}
      </div>
      {metadataSummary && (
        <p className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
          {t("sync.conflicts.metadataChanged", { fields: metadataSummary })}
        </p>
      )}
    </section>
  );
}

/**
 * Pantalla de revisión de conflictos lado a lado (spec 018 §8, RF-107, RF-108, RF-111).
 */
export function ConflictReviewDialog({
  open,
  conflicts,
  initialConflictId,
  loadComparison,
  onResolve,
  onClose,
  returnFocusTo,
}: ConflictReviewDialogProps) {
  const { t, i18n } = useTranslation();
  const wideLocalId = useId();
  const wideRemoteId = useId();
  const narrowLocalId = useId();
  const narrowRemoteId = useId();

  const [activeId, setActiveId] = useState<string | null>(() => initialConflictId ?? conflicts[0]?.id ?? null);
  const [comparison, setComparison] = useState<ConflictComparisonData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resolving, setResolving] = useState<ConflictResolutionChoice | null>(null);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [narrowMode, setNarrowMode] = useState<NarrowViewMode>("compare");
  const [reloadTick, setReloadTick] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const lastIndexRef = useRef(0);

  // Al abrirse el diálogo, sincronizar selección inicial y limpiar avisos previos.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const target =
        initialConflictId && conflicts.some((c) => c.id === initialConflictId)
          ? initialConflictId
          : (conflicts[0]?.id ?? null);
      setActiveId(target);
      setOnlyChanges(false);
      setResolveError(null);
      setAnnouncement("");
    }
    wasOpenRef.current = open;
  }, [open, initialConflictId, conflicts]);

  // Si la lista cambia (p. ej. tras resolver un conflicto), conservar un índice válido.
  useEffect(() => {
    if (conflicts.length === 0) {
      setActiveId(null);
      setComparison(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    const existingIdx = activeId ? conflicts.findIndex((c) => c.id === activeId) : -1;
    if (existingIdx >= 0) {
      lastIndexRef.current = existingIdx;
      return;
    }
    const nextIdx = Math.min(lastIndexRef.current, conflicts.length - 1);
    setActiveId(conflicts[nextIdx]?.id ?? null);
  }, [conflicts, activeId]);

  const activeIndex = useMemo(() => {
    if (!activeId) return conflicts.length > 0 ? 0 : -1;
    const idx = conflicts.findIndex((c) => c.id === activeId);
    return idx >= 0 ? idx : conflicts.length > 0 ? 0 : -1;
  }, [conflicts, activeId]);

  const activeConflict = activeIndex >= 0 ? conflicts[activeIndex] ?? null : null;

  useEffect(() => {
    if (!open || !activeConflict) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setResolveError(null);
    setComparison(null);
    setOnlyChanges(false);

    void loadComparison(activeConflict)
      .then((data) => {
        if (cancelled) return;
        setComparison(data);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeConflict, loadComparison, reloadTick]);

  const handleResolve = useCallback(
    async (choice: ConflictResolutionChoice) => {
      if (!activeConflict || resolving) return;
      setResolving(choice);
      setResolveError(null);
      try {
        await onResolve(activeConflict, choice);
        setAnnouncement(
          conflicts.length <= 1
            ? t("sync.conflicts.allResolvedAnnouncement")
            : t("sync.conflicts.resolvedAnnouncement"),
        );
      } catch (err) {
        setResolveError(err instanceof Error ? err.message : String(err));
      } finally {
        setResolving(null);
      }
    },
    [activeConflict, resolving, onResolve, conflicts.length, t],
  );

  const goPrev = () => {
    if (activeIndex > 0 && !resolving) {
      setActiveId(conflicts[activeIndex - 1]!.id);
    }
  };

  const goNext = () => {
    if (activeIndex >= 0 && activeIndex < conflicts.length - 1 && !resolving) {
      setActiveId(conflicts[activeIndex + 1]!.id);
    }
  };

  const stats = useMemo(() => {
    const rows = comparison?.rows ?? [];
    let changed = 0;
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (const row of rows) {
      if (row.status === "changed") changed++;
      else if (row.status === "added") added++;
      else if (row.status === "removed") removed++;
      else unchanged++;
    }
    return { changed, added, removed, unchanged };
  }, [comparison]);

  const visibleRows = useMemo(() => {
    const rows = comparison?.rows ?? [];
    return onlyChanges ? rows.filter((r) => r.status !== "unchanged") : rows;
  }, [comparison, onlyChanges]);

  const metadataSummary = useMemo(() => {
    if (!comparison || comparison.metadataDiffs.length === 0) return null;
    return comparison.metadataDiffs
      .map((field) => t(`sync.conflicts.meta.${field}`, { defaultValue: field }))
      .join(", ");
  }, [comparison, t]);

  const titleDiffers = Boolean(
    comparison && comparison.localTitle.trim() !== comparison.remoteTitle.trim(),
  );

  const localUpdatedLabel = comparison ? formatDateTime(comparison.localUpdatedAt, i18n.language) : "";
  const remoteUpdatedLabel = comparison ? formatDateTime(comparison.remoteUpdatedAt, i18n.language) : "";

  const conflictMenuOptions = useMemo(
    () =>
      conflicts.map((c) => ({
        value: c.id,
        label: `${cleanConflictTitle(c.title)} · ${c.sourceDeviceName}`,
      })),
    [conflicts],
  );

  return (
    <FullScreenDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !resolving) onClose();
      }}
      onEscapeKeyDown={(e) => {
        if (resolving) e.preventDefault();
      }}
      title={t("sync.conflicts.reviewTitle")}
      {...(returnFocusTo ? { returnFocusTo } : {})}
    >
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--c-border)] bg-[var(--c-sidebar)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="warning" size={16} className="shrink-0 text-[var(--c-warning)]" />
          <h2 className="truncate text-[length:var(--text-dialog-title-size)] font-semibold text-[var(--c-text)]">
            {t("sync.conflicts.reviewTitle")}
          </h2>
          {conflicts.length > 0 && <CountBadge value={conflicts.length} />}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {conflicts.length > 1 && (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={goPrev}
                disabled={activeIndex <= 0 || Boolean(resolving)}
              >
                {t("sync.conflicts.prev")}
              </Button>
              <span className="tabular-nums text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                {t("sync.conflicts.counter", { current: activeIndex + 1, total: conflicts.length })}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={goNext}
                disabled={activeIndex >= conflicts.length - 1 || Boolean(resolving)}
              >
                {t("sync.conflicts.next")}
              </Button>
            </div>
          )}
          <IconButton
            icon="close"
            label={t("sync.conflicts.close")}
            onClick={() => {
              if (!resolving) onClose();
            }}
            disabled={Boolean(resolving)}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {conflicts.length > 1 && (
          <aside
            aria-label={t("sync.conflicts.listLabel")}
            className="hidden min-[65rem]:flex w-[var(--size-sidebar-width)] shrink-0 flex-col overflow-y-auto border-r border-[var(--c-border)] bg-[var(--c-sidebar)] p-2"
          >
            <ul className="flex flex-col gap-1">
              {conflicts.map((item) => {
                const active = item.id === activeConflict?.id;
                return (
                  <li key={item.id}>
                    <PlainButton
                      aria-current={active ? "true" : undefined}
                      disabled={Boolean(resolving)}
                      onClick={() => setActiveId(item.id)}
                      className={cx(
                        "flex w-full flex-col gap-0.5 rounded-[var(--radius-base)] border-l-2 px-2.5 py-2 text-left transition-colors duration-[var(--motion-fast)] disabled:cursor-not-allowed disabled:opacity-50",
                        active
                          ? "border-l-[var(--c-accent)] bg-[var(--c-raised)] text-[var(--c-text)]"
                          : "border-l-transparent text-[var(--c-text)] hover:bg-[var(--c-raised)]",
                      )}
                    >
                      <span className="truncate text-[length:var(--text-ui-small-size)] font-medium">
                        {cleanConflictTitle(item.title)}
                      </span>
                      <span className="truncate tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                        {item.sourceDeviceName} · {formatDateTime(item.conflictAt, i18n.language)}
                      </span>
                    </PlainButton>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
          {conflicts.length > 1 && activeConflict && (
            <div className="flex items-center min-[65rem]:hidden">
              <ChoiceMenu
                label={t("sync.conflicts.selectConflict")}
                value={activeConflict.id}
                onChange={setActiveId}
                options={conflictMenuOptions}
                disabled={Boolean(resolving)}
                className="w-full"
              />
            </div>
          )}

          {conflicts.length === 0 ? (
            <div className="m-auto">
              <EmptyState
                icon="success"
                title={t("sync.conflicts.emptyTitle")}
                description={t("sync.conflicts.emptyDescription")}
                action={
                  <Button variant="primary" onClick={onClose}>
                    {t("sync.conflicts.close")}
                  </Button>
                }
              />
            </div>
          ) : loading ? (
            <div
              aria-busy="true"
              aria-label={t("sync.conflicts.loadingLabel")}
              className="flex flex-col gap-4"
            >
              <Skeleton height={28} width={280} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <Skeleton height={72} />
                  <Skeleton height={64} />
                  <Skeleton height={64} />
                </div>
                <div className="flex flex-col gap-3">
                  <Skeleton height={72} />
                  <Skeleton height={64} />
                  <Skeleton height={64} />
                </div>
              </div>
            </div>
          ) : loadError ? (
            <InlineAlert
              tone="error"
              title={t("sync.conflicts.loadErrorTitle")}
              action={{
                label: t("sync.conflicts.retry"),
                onClick: () => setReloadTick((n) => n + 1),
              }}
            >
              {loadError}
            </InlineAlert>
          ) : comparison ? (
            <>
              {resolveError && <InlineAlert tone="error">{resolveError}</InlineAlert>}

              {comparison.sameContent && (
                <InlineAlert tone="info">{t("sync.conflicts.sameContentNotice")}</InlineAlert>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate text-[length:var(--text-component-size)] font-semibold text-[var(--c-text)]">
                    {comparison.localTitle || comparison.remoteTitle}
                  </span>
                  {stats.changed > 0 && (
                    <Chip tone="warning">
                      <span className="inline-flex items-center gap-1">
                        <Icon name="edit" size={14} />
                        {t("sync.conflicts.summaryChanged", { count: stats.changed })}
                      </span>
                    </Chip>
                  )}
                  {stats.added > 0 && (
                    <Chip tone="success">
                      <span className="inline-flex items-center gap-1">
                        <Icon name="create" size={14} />
                        {t("sync.conflicts.summaryAdded", { count: stats.added })}
                      </span>
                    </Chip>
                  )}
                  {stats.removed > 0 && (
                    <Chip tone="error">
                      <span className="inline-flex items-center gap-1">
                        <Icon name="delete" size={14} />
                        {t("sync.conflicts.summaryRemoved", { count: stats.removed })}
                      </span>
                    </Chip>
                  )}
                </div>

                {stats.unchanged > 0 && (
                  <Switch
                    label={t("sync.conflicts.onlyChanges")}
                    checked={onlyChanges}
                    onChange={setOnlyChanges}
                  />
                )}
              </div>

              {/* Vista ancha: columnas lado a lado emparejadas en la misma rejilla */}
              <div data-conflict-layout="wide" className="hidden md:flex md:flex-col md:gap-3">
                <div className="grid grid-cols-2 gap-4">
                  <VersionHeaderCard
                    headingId={wideLocalId}
                    badgeTone="info"
                    badgeLabel={t("sync.conflicts.localHeading")}
                    deviceName={comparison.localDeviceName}
                    updatedAtLabel={localUpdatedLabel}
                    title={comparison.localTitle}
                    titleDiffers={titleDiffers}
                    metadataSummary={metadataSummary}
                  />
                  <VersionHeaderCard
                    headingId={wideRemoteId}
                    badgeTone="warning"
                    badgeLabel={t("sync.conflicts.remoteHeading")}
                    deviceName={comparison.remoteDeviceName}
                    updatedAtLabel={remoteUpdatedLabel}
                    title={comparison.remoteTitle}
                    titleDiffers={titleDiffers}
                    metadataSummary={metadataSummary}
                  />
                </div>

                {visibleRows.length === 0 ? (
                  <p className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-4 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                    {t("sync.conflicts.noVisibleChanges")}
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {visibleRows.map((row, idx) => (
                      <div
                        key={`${row.local?.id ?? "none"}-${row.remote?.id ?? "none"}-${idx}`}
                        className="grid grid-cols-2 gap-4"
                      >
                        <DiffBlockCell block={row.local} status={row.status} />
                        <DiffBlockCell block={row.remote} status={row.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Vista estrecha: alternar versión o comparar en pares apilados */}
              <div data-conflict-layout="narrow" className="flex flex-col gap-3 md:hidden">
                <Segmented
                  label={t("sync.conflicts.viewModeLabel")}
                  value={narrowMode}
                  onChange={(v) => setNarrowMode(v as NarrowViewMode)}
                  options={[
                    { value: "local", label: t("sync.conflicts.localHeading") },
                    { value: "remote", label: t("sync.conflicts.remoteHeading") },
                    { value: "compare", label: t("sync.conflicts.compareView") },
                  ]}
                  compact
                />

                {narrowMode === "local" && (
                  <>
                    <VersionHeaderCard
                      headingId={narrowLocalId}
                      badgeTone="info"
                      badgeLabel={t("sync.conflicts.localHeading")}
                      deviceName={comparison.localDeviceName}
                      updatedAtLabel={localUpdatedLabel}
                      title={comparison.localTitle}
                      titleDiffers={titleDiffers}
                      metadataSummary={metadataSummary}
                    />
                    {visibleRows.length === 0 ? (
                      <p className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-4 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                        {t("sync.conflicts.noVisibleChanges")}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {visibleRows.map((row, idx) => (
                          <DiffBlockCell
                            key={`local-${row.local?.id ?? "none"}-${idx}`}
                            block={row.local}
                            status={row.status}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}

                {narrowMode === "remote" && (
                  <>
                    <VersionHeaderCard
                      headingId={narrowRemoteId}
                      badgeTone="warning"
                      badgeLabel={t("sync.conflicts.remoteHeading")}
                      deviceName={comparison.remoteDeviceName}
                      updatedAtLabel={remoteUpdatedLabel}
                      title={comparison.remoteTitle}
                      titleDiffers={titleDiffers}
                      metadataSummary={metadataSummary}
                    />
                    {visibleRows.length === 0 ? (
                      <p className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-4 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                        {t("sync.conflicts.noVisibleChanges")}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {visibleRows.map((row, idx) => (
                          <DiffBlockCell
                            key={`remote-${row.remote?.id ?? "none"}-${idx}`}
                            block={row.remote}
                            status={row.status}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}

                {narrowMode === "compare" && (
                  <>
                    <div className="flex flex-col gap-2">
                      <VersionHeaderCard
                        headingId={narrowLocalId}
                        badgeTone="info"
                        badgeLabel={t("sync.conflicts.localHeading")}
                        deviceName={comparison.localDeviceName}
                        updatedAtLabel={localUpdatedLabel}
                        title={comparison.localTitle}
                        titleDiffers={titleDiffers}
                        metadataSummary={metadataSummary}
                      />
                      <VersionHeaderCard
                        headingId={narrowRemoteId}
                        badgeTone="warning"
                        badgeLabel={t("sync.conflicts.remoteHeading")}
                        deviceName={comparison.remoteDeviceName}
                        updatedAtLabel={remoteUpdatedLabel}
                        title={comparison.remoteTitle}
                        titleDiffers={titleDiffers}
                        metadataSummary={metadataSummary}
                      />
                    </div>
                    {visibleRows.length === 0 ? (
                      <p className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-4 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                        {t("sync.conflicts.noVisibleChanges")}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {visibleRows.map((row, idx) => (
                          <div
                            key={`pair-${row.local?.id ?? "none"}-${row.remote?.id ?? "none"}-${idx}`}
                            className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)]/50 p-2"
                          >
                            <DiffBlockCell
                              block={row.local}
                              status={row.status}
                              sideLabel={t("sync.conflicts.localHeading")}
                              sideTone="info"
                            />
                            <DiffBlockCell
                              block={row.remote}
                              status={row.status}
                              sideLabel={t("sync.conflicts.remoteHeading")}
                              sideTone="warning"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {conflicts.length > 0 && (
        <ActionBar
          className="shrink-0 px-4 py-3"
          end={
            <>
              <Button
                variant="secondary"
                loading={resolving === "keep_both"}
                disabled={Boolean(resolving) || loading || !comparison}
                onClick={() => void handleResolve("keep_both")}
              >
                {t("sync.conflicts.keepBoth")}
              </Button>
              <Button
                variant="secondary"
                loading={resolving === "keep_remote"}
                disabled={Boolean(resolving) || loading || !comparison}
                onClick={() => void handleResolve("keep_remote")}
              >
                {t("sync.conflicts.keepRemote")}
              </Button>
              <Button
                variant="primary"
                loading={resolving === "keep_local"}
                disabled={Boolean(resolving) || loading || !comparison}
                onClick={() => void handleResolve("keep_local")}
              >
                {t("sync.conflicts.keepLocal")}
              </Button>
            </>
          }
        >
          <p className="flex items-center gap-1.5 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
            <Icon name="info" size={14} className="shrink-0" />
            <span>{t("sync.conflicts.historyNotice")}</span>
          </p>
        </ActionBar>
      )}
    </FullScreenDialog>
  );
}
