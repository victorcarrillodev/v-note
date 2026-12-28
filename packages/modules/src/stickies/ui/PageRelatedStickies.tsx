import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Button, Icon, PlainButton, cx, stickySurface, stickySurfaceVars } from "@vnote/shared/design";
import type { StickyColor, StickyColorStyle } from "../domain/types";

export interface RelatedStickyItem {
  id: string;
  boardId: string;
  title: string;
  snippet: string;
  color: StickyColor;
  colorStyle?: StickyColorStyle;
}

/**
 * Sección discreta al pie de una página/subpágina con sus sticky notes vinculadas
 * como mini-tarjetas clicables + botón rápido para crear una nueva ligada a esta página.
 */
export function PageRelatedStickies({
  items,
  onOpenSticky,
  onCreateForPage,
}: {
  items: readonly RelatedStickyItem[];
  onOpenSticky: (boardId: string, noteId: string) => void;
  onCreateForPage: () => void;
}) {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t("stickies.link.relatedTitle")}
      className="mt-6 flex flex-col gap-3 border-t border-[var(--c-border)] pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text-muted)]">
          <Icon name="stickyNote" size={14} className="text-[var(--c-accent)]" />
          <span>{t("stickies.link.relatedTitle")}</span>
          {items.length > 0 && <span>({items.length})</span>}
        </div>
        <Button size="sm" variant="ghost" onClick={onCreateForPage}>
          <Icon name="create" size={14} />
          {t("stickies.link.newForPage")}
        </Button>
      </div>

      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const surface = stickySurface(item.color, item.colorStyle ?? "fill");
            const isPanel = item.colorStyle === "panel";
            return (
              <PlainButton
                key={item.id}
                onClick={() => onOpenSticky(item.boardId, item.id)}
                style={{ ...(stickySurfaceVars(surface) as CSSProperties), background: surface.background, color: surface.textColor, borderColor: surface.borderColor }}
                className={cx(
                  "flex flex-col rounded-[var(--radius-md)] border text-left transition-shadow hover:border-[var(--c-accent)] hover:shadow-[var(--elevation-1)]",
                  isPanel ? "p-1.5" : "p-3",
                )}
              >
                <span
                  style={isPanel ? { background: surface.panelBg, color: surface.textColor } : undefined}
                  className={cx("flex w-full flex-col gap-1", isPanel && "rounded-[var(--radius-xs)] p-2")}
                >
                  <span className="truncate text-[length:var(--text-ui-small-size)] font-semibold">
                    {item.title || t("stickies.untitled")}
                  </span>
                  {item.snippet && (
                    <span style={{ color: surface.mutedColor }} className="line-clamp-2 text-[length:var(--text-note-size)]">
                      {item.snippet}
                    </span>
                  )}
                </span>
              </PlainButton>
            );
          })}
        </div>
      )}
    </section>
  );
}
