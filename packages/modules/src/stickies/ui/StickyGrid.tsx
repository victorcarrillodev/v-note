import { useState } from "react";
import { useTranslation } from "react-i18next";
import { reorderGridIds } from "../domain/layout";
import type { StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";

/** Cuadrícula responsiva de post-its con sección superior de fijados y reordenamiento por arrastre. */
export function StickyGrid({
  notes,
  actions,
  onReorder,
  reorderable = true,
}: {
  notes: readonly StickyNote[];
  actions: StickyCardActions;
  onReorder: (orderedIds: string[]) => void;
  reorderable?: boolean;
}) {
  const { t } = useTranslation();
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const pinned = notes.filter((n) => n.pinned);
  const others = notes.filter((n) => !n.pinned);

  const renderList = (list: readonly StickyNote[]) => (
    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {list.map((note) => (
        <div
          key={note.id}
          draggable={reorderable}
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
          <StickyCard
            note={note}
            actions={actions}
            dragHandleProps={reorderable ? { "data-drag-handle": note.id } : undefined}
          />
        </div>
      ))}
    </div>
  );

  if (pinned.length === 0) return renderList(others);

  return (
    <div className="flex flex-col gap-5">
      <section aria-label={t("stickies.pinnedSection")} className="flex flex-col gap-2">
        <h2 className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
          {t("stickies.pinnedSection")}
        </h2>
        {renderList(pinned)}
      </section>
      {others.length > 0 && (
        <section aria-label={t("stickies.othersSection")} className="flex flex-col gap-2">
          <h2 className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
            {t("stickies.othersSection")}
          </h2>
          {renderList(others)}
        </section>
      )}
    </div>
  );
}
