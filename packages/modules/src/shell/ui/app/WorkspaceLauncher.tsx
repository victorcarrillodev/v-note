import { useTranslation } from "react-i18next";
import { parseIcon } from "@vnote/modules/content";
import type { Bindings } from "@vnote/modules/settings";
import { formatCombo, toAriaShortcut, relativeParts, type Platform } from "@vnote/modules/settings/ui";
import { Button, PlainButton, Card, EmptyState, Icon, MUTED, cx } from "@vnote/shared/design";
import { LAUNCHER_SHORTCUT_IDS, type RecentPageEntry } from "../../domain/launcher";

export interface WorkspaceLauncherProps {
  workspaceName: string;
  recentPages: readonly RecentPageEntry[];
  now?: number | undefined;
  bindings: Bindings;
  platform: Platform;
  onOpenSearch: () => void;
  onOpenPage: (id: string) => void;
  onCreatePage: () => void;
  onCreateDatabase: () => void;
  onCreateBoard: () => void;
  onCreateSticky?: (() => void) | undefined;
  onOpenCapture?: (() => void) | undefined;
}

const SHORTCUT_LABELS: Record<string, string> = {
  "palette.open": "launcher.shortcutPalette",
  "search.open": "launcher.shortcutSearch",
  "page.new": "launcher.shortcutNewPage",
  "capture.open": "launcher.shortcutCapture",
};

const KBD =
  "shrink-0 rounded-[var(--radius-xs)] border border-[var(--c-border)] bg-[var(--c-raised)] px-2 py-0.5 font-mono text-[length:var(--text-note-size)] leading-[var(--text-note-line)] text-[var(--c-text-muted)]";

function EntryIcon({ kind, icon }: { kind: RecentPageEntry["kind"]; icon: string | null }) {
  const custom = parseIcon(icon);
  if (custom?.kind === "emoji") {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 shrink-0 items-center justify-center text-[length:var(--text-ui-size)] leading-none"
      >
        {custom.text}
      </span>
    );
  }
  const name = kind === "database" ? "database" : kind === "board" ? "board" : "note";
  return (
    <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--c-text-muted)]">
      <Icon name={name} size={16} />
    </span>
  );
}

/**
 * Lanzador minimalista cuando no hay ninguna página abierta en el espacio de trabajo:
 * saludo del espacio, búsqueda rápida, acciones de creación, páginas recientes y atajos clave.
 */
export function WorkspaceLauncher({
  workspaceName,
  recentPages,
  now = Date.now(),
  bindings,
  platform,
  onOpenSearch,
  onOpenPage,
  onCreatePage,
  onCreateDatabase,
  onCreateBoard,
  onCreateSticky,
  onOpenCapture,
}: WorkspaceLauncherProps) {
  const { t } = useTranslation();

  const searchCombo = bindings["palette.open"] ?? null;
  const searchShortcut = formatCombo(searchCombo, platform, t);
  const searchAriaShortcut = toAriaShortcut(searchCombo, platform);

  const shortcuts = LAUNCHER_SHORTCUT_IDS.flatMap((id) => {
    const combo = bindings[id] ?? null;
    if (!combo) return [];
    const formatted = formatCombo(combo, platform, t);
    const labelKey = SHORTCUT_LABELS[id];
    if (!formatted || !labelKey) return [];
    return [{ id, label: t(labelKey), combo: formatted }];
  });

  return (
    <div
      data-fade-in
      className="mx-auto flex min-h-full w-full max-w-[var(--size-palette-width)] flex-col justify-center gap-6 px-6 py-12 text-[var(--c-text)]"
    >
      <header className="flex flex-col gap-1">
        <h1 className="break-words text-[length:var(--text-h1-size)] font-bold leading-[var(--text-h1-line)] tracking-tight text-[var(--c-text)]">
          {workspaceName}
        </h1>
        <p className={MUTED}>{t("launcher.subtitle")}</p>
      </header>

      <div className="flex flex-col gap-3">
        <PlainButton
          onClick={onOpenSearch}
          {...(searchAriaShortcut ? { "aria-keyshortcuts": searchAriaShortcut } : {})}
          className="flex h-11 w-full items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--c-border-control)] bg-[var(--c-card)] px-4 text-[length:var(--text-ui-size)] text-[var(--c-text-placeholder)] shadow-[var(--elevation-1)] transition-[background-color,border-color,box-shadow] duration-[var(--motion-fast)] hover:border-[var(--c-text-muted)] hover:bg-[var(--c-raised)] active:bg-[var(--c-border)]"
        >
          <Icon name="search" size={16} className="shrink-0 text-[var(--c-text-muted)]" />
          <span className="min-w-0 flex-1 truncate text-left">{t("launcher.searchPlaceholder")}</span>
          {searchShortcut && (
            <kbd aria-hidden="true" className={KBD}>
              {searchShortcut}
            </kbd>
          )}
        </PlainButton>

        <div role="group" aria-label={t("launcher.quickActions")} className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={onCreatePage}>
            <Icon name="create" size={16} />
            {t("launcher.newPage")}
          </Button>
          <Button variant="secondary" onClick={onCreateDatabase}>
            <Icon name="database" size={16} />
            {t("launcher.newDatabase")}
          </Button>
          <Button variant="secondary" onClick={onCreateBoard}>
            <Icon name="board" size={16} />
            {t("launcher.newBoard")}
          </Button>
          {onCreateSticky && (
            <Button variant="secondary" onClick={onCreateSticky}>
              <Icon name="stickyNote" size={16} />
              {t("launcher.newSticky")}
            </Button>
          )}
          {onOpenCapture && (
            <Button variant="secondary" onClick={onOpenCapture}>
              <Icon name="inbox" size={16} />
              {t("launcher.quickCapture")}
            </Button>
          )}
        </div>
      </div>

      {recentPages.length > 0 ? (
        <section aria-labelledby="launcher-recent-heading" className="flex flex-col gap-2">
          <h2
            id="launcher-recent-heading"
            className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]"
          >
            {t("launcher.recentTitle")}
          </h2>
          <Card className="!p-2">
            <ul aria-labelledby="launcher-recent-heading" className="flex flex-col gap-1">
              {recentPages.map((entry) => {
                const title = entry.title.trim() === "" ? t("app.untitled") : entry.title;
                const parts = relativeParts(Math.max(0, now - entry.updatedAt));
                const updated = t(`launcher.updated.${parts.key}`, { count: parts.count });
                const isoDate = Number.isFinite(entry.updatedAt) ? new Date(entry.updatedAt).toISOString() : undefined;
                return (
                  <li key={entry.id}>
                    <PlainButton
                      onClick={() => onOpenPage(entry.id)}
                      className="flex min-h-10 w-full items-center gap-3 rounded-[var(--radius-base)] px-3 py-2 text-left text-[length:var(--text-ui-size)] text-[var(--c-text)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)] active:bg-[var(--c-border)] [@media(pointer:coarse)]:min-h-11"
                    >
                      <EntryIcon kind={entry.kind} icon={entry.icon} />
                      <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
                      <time
                        {...(isoDate ? { dateTime: isoDate } : {})}
                        className="shrink-0 text-[length:var(--text-note-size)] tabular-nums text-[var(--c-text-muted)]"
                      >
                        {updated}
                      </time>
                    </PlainButton>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : (
        <Card>
          <EmptyState icon="note" title={t("launcher.emptyTitle")} description={t("launcher.emptyHint")} />
        </Card>
      )}

      {shortcuts.length > 0 && (
        <footer
          aria-label={t("launcher.shortcutsLabel")}
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[var(--c-border)] pt-4"
        >
          {shortcuts.map((s) => (
            <span key={s.id} className={cx("inline-flex items-center gap-2", MUTED)}>
              <kbd className={KBD}>{s.combo}</kbd>
              <span>{s.label}</span>
            </span>
          ))}
        </footer>
      )}
    </div>
  );
}
