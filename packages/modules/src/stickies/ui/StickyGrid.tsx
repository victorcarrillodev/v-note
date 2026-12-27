import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CountBadge, MUTED, accentSwatch, cx } from "@vnote/shared/design";
import { reorderGridIds } from "../domain/layout";
import type { StickyGroup, StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";

/** Cuadrícula responsiva de sticky notes: agrupa por secciones de grupo si existen, o separa fijadas y otras. */
export function StickyGrid({
  notes,
  groups = [],
  hasFilters = false,
  actions,
  onReorder,
  reorderable = true,
}: {
  notes: readonly StickyNote[];
  groups?: readonly StickyGroup[];
  hasFilters?: boolean;
  actions: StickyCardActions;
  onReorder: (orderedIds: string[]) => void;
  reorderable?: boolean;
}) {
  const { t } = useTranslation();
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const renderList = (list: readonly StickyNote[]) => (
    <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {list.map((note) => (
        <div
          key={note.id}
          draggable={reorderable}
          className={cx(draggingId === note.id && "opacity-60")}
          onDragStart={() => setDraggingId(note.id)}
          onDragOver={(e) => {
            if (reorderable && draggingId && draggingId !== note.id) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!reorderable || !draggingId || draggingId === note.id) return;
            e.preventDefault();
            const next = reorderGridIds(notes.map((n) => n.id), draggingId, note.id);
            setDraggingId(null);
            onReorder(next);
          }}
          onDragEnd={() => setDraggingId(null)}
        >
          <StickyCard note={note} actions={actions} groups={groups} />
        </div>
      ))}
    </div>
  );

  if (groups.length > 0) {
    const groupIds = new Set(groups.map((g) => g.id));
    const ungrouped = notes.filter((n) => !n.groupId || !groupIds.has(n.groupId));

    return (
      <div className="flex flex-col gap-6">
        {groups.map((g) => {
          const groupNotes = notes.filter((n) => n.groupId === g.id);
          if (hasFilters && groupNotes.length === 0) return null;
          const title = g.title.trim() || t("stickies.canvas.groupTitle");
          return (
            <section
              key={g.id}
              data-testid={`grid-group-${g.id}`}
              aria-label={title}
              className="flex flex-col gap-2.5"
            >
              <header className="flex items-center gap-2 border-b border-[var(--c-border)] pb-1.5">
                <span
                  aria-hidden="true"
                  style={{ background: accentSwatch(g.color) }}
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--c-border-control)]"
                />
                <h2 className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                  {title}
                </h2>
                <CountBadge value={groupNotes.length} />
              </header>
              {groupNotes.length > 0 ? (
                renderList(groupNotes)
              ) : (
                <p className={MUTED}>{t("stickies.empty")}</p>
              )}
            </section>
          );
        })}

        {ungrouped.length > 0 && (
          <section aria-label={t("stickies.ungroupedSection")} className="flex flex-col gap-2.5">
            <header className="flex items-center gap-2 border-b border-[var(--c-border)] pb-1.5">
              <h2 className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                {t("stickies.ungroupedSection")}
              </h2>
              <CountBadge value={ungrouped.length} />
            </header>
            {renderList(ungrouped)}
          </section>
        )}
      </div>
    );
  }

  const pinned = notes.filter((n) => n.pinned);
  const others = notes.filter((n) => !n.pinned);

  if (pinned.length === 0) return renderList(others);

  return (
    <div className="flex flex-col gap-6">
      <section aria-label={t("stickies.pinnedSection")} className="flex flex-col gap-2.5">
        <h2 className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
          {t("stickies.pinnedSection")}
        </h2>
        {renderList(pinned)}
      </section>
      {others.length > 0 && (
        <section aria-label={t("stickies.othersSection")} className="flex flex-col gap-2.5">
          <h2 className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
            {t("stickies.othersSection")}
          </h2>
          {renderList(others)}
        </section>
      )}
    </div>
  );
}
