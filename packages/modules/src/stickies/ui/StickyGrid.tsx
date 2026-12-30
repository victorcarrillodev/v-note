import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CountBadge, MUTED, accentSwatch, cx } from "@vnote/shared/design";
import { reorderGridIds } from "../domain/layout";
import type { StickyGroup, StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";

const POINTER_THRESHOLD_PX = 6;
const INTERACTIVE_SELECTOR = "button, input, textarea, select, a, [role='button']";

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
  const pointerDrag = useRef<{ id: string; startX: number; startY: number; active: boolean; overId: string | null } | null>(null);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  useEffect(() => {
    const cancel = () => {
      if (!pointerDrag.current) return;
      pointerDrag.current = null;
      setDraggingId(null);
    };
    const onMove = (e: PointerEvent) => {
      const d = pointerDrag.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < POINTER_THRESHOLD_PX) return;
        d.active = true;
        setDraggingId(d.id);
      }
      const hit = (document.elementsFromPoint?.(e.clientX, e.clientY) ?? [])
        .map((el) => el.closest?.("[data-grid-note-id]")?.getAttribute("data-grid-note-id") ?? null)
        .find((id): id is string => Boolean(id && id !== d.id));
      d.overId = hit ?? null;
    };
    const onUp = () => {
      const d = pointerDrag.current;
      pointerDrag.current = null;
      if (!d) return;
      setDraggingId(null);
      if (d.active && d.overId && d.overId !== d.id) {
        onReorderRef.current(reorderGridIds(notesRef.current.map((n) => n.id), d.id, d.overId));
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
    };
  }, []);

  const renderList = (list: readonly StickyNote[]) => (
    <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {list.map((note) => (
        <div
          key={note.id}
          data-grid-note-id={note.id}
          draggable={reorderable}
          className={cx(draggingId === note.id && "opacity-60")}
          onPointerDown={(e) => {
            if (!reorderable || e.button !== 0) return;
            if ((e.target as Element | null)?.closest?.(INTERACTIVE_SELECTOR)) return;
            pointerDrag.current = { id: note.id, startX: e.clientX, startY: e.clientY, active: false, overId: null };
          }}
          onDragStart={(e) => {
            pointerDrag.current = null;
            setDraggingId(note.id);
            e.dataTransfer?.setData("text/plain", note.id);
            if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
          }}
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
