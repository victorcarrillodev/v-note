import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ChoiceMenu, ConfirmDialog, EmptyState, Icon, Menu, Segmented, TextField } from "@vnote/shared/design";
import { boardViewModeOf, STICKY_COLORS, type BoardViewMode, type StickyBoard, type StickyColor, type StickyGroup, type StickyNote } from "../domain/types";
import type { StickyService } from "../application/stickyService";
import type { StickyCardActions } from "./StickyCard";
import { StickyCanvas } from "./StickyCanvas";
import { StickyDetailDialog } from "./StickyDetailDialog";
import { StickyGrid } from "./StickyGrid";

type Scope = "active" | "archive" | "trash";

/** Vista principal de Post-its: múltiples tableros, alternancia Cuadrícula/Lienzo, filtros, Archivo y Papelera. */
export function StickiesView({
  service,
  activeBoardId,
  onSelectBoard,
  onBoardsChanged,
  onConvertToPage,
  onOpenPageLink,
  onNotify,
  onExportMarkdown,
}: {
  service: StickyService;
  activeBoardId: string | null;
  onSelectBoard: (id: string) => void;
  onBoardsChanged?: () => void;
  onConvertToPage: (title: string, markdown: string) => Promise<string>;
  onOpenPageLink?: (title: string) => void;
  onNotify?: (message: string, undo?: () => void) => void;
  onExportMarkdown?: (filename: string, markdown: string) => void;
}) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<StickyBoard[]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [groups, setGroups] = useState<StickyGroup[]>([]);
  const [scope, setScope] = useState<Scope>("active");
  const [query, setQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<string>("");
  const [tagFilter, setTagFilter] = useState<string>("");
  const [expanded, setExpanded] = useState<StickyNote | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmDeleteBoard, setConfirmDeleteBoard] = useState(false);

  const currentBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? boards[0] ?? null,
    [boards, activeBoardId],
  );

  const reload = useCallback(async () => {
    let list = await service.listBoards();
    if (list.length === 0) {
      const def = await service.ensureDefaultBoard(t("stickies.defaultBoard"));
      list = [def];
      onBoardsChanged?.();
    }
    setBoards(list);
    const target = list.find((b) => b.id === activeBoardId) ?? list[0]!;
    if (target.id !== activeBoardId) onSelectBoard(target.id);
    const [n, g] = await Promise.all([service.listNotes(target.id), service.listGroups(target.id)]);
    setNotes(n);
    setGroups(g);
  }, [service, activeBoardId, onSelectBoard, onBoardsChanged, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) for (const tag of n.tags) set.add(tag);
    return [...set].sort();
  }, [notes]);

  const visibleNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (scope === "trash") {
        if (n.trashedAt === null) return false;
      } else if (scope === "archive") {
        if (n.trashedAt !== null || !n.archived) return false;
      } else {
        if (n.trashedAt !== null || n.archived) return false;
      }
      if (colorFilter && n.color !== colorFilter) return false;
      if (tagFilter && !n.tags.includes(tagFilter)) return false;
      if (q && !n.title.toLowerCase().includes(q) && !n.body.toLowerCase().includes(q) && !n.tags.some((tg) => tg.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [notes, scope, query, colorFilter, tagFilter]);

  const actions: StickyCardActions = {
    onUpdate: (id, patch) => void service.updateNote(id, patch).then(reload),
    onToggleChecklist: (id, lineIndex) => void service.toggleChecklist(id, lineIndex).then(reload),
    onPin: (id, pinned) => void service.setPinned(id, pinned).then(reload),
    onArchive: (id, archived) => void service.setArchived(id, archived).then(reload),
    onDuplicate: (id) => void service.duplicateNote(id).then(reload),
    onCopy: (note) => {
      const txt = [note.title.trim(), note.body.trim()].filter(Boolean).join("\n\n");
      void navigator.clipboard?.writeText(txt);
      onNotify?.(t("stickies.actions.copied"));
    },
    onConvertToPage: (id) => {
      void service.convertToPage(id, onConvertToPage).then((pid) => {
        if (pid) onNotify?.(t("stickies.actions.converted"));
      });
    },
    onExportMarkdown: (id) => {
      void service.exportNoteMarkdown(id).then((md) => {
        if (md) onExportMarkdown?.(`post-it-${id}.md`, md);
      });
    },
    onTrash: (id) => {
      void service.trashNote(id).then(() => {
        void reload();
        onNotify?.(t("stickies.actions.trashed"), () => {
          void service.restoreNote(id).then(reload);
        });
      });
    },
    onRestore: (id) => void service.restoreNote(id).then(reload),
    onDeleteForever: (id) => setConfirmDeleteId(id),
    onExpand: (note) => setExpanded(note),
    ...(onOpenPageLink ? { onOpenPageLink } : {}),
  };

  if (!currentBoard) return null;

  const viewMode: BoardViewMode = scope === "active" ? currentBoard.viewMode : "grid";
  const emptyText =
    scope === "trash" ? t("stickies.emptyTrash") : scope === "archive" ? t("stickies.emptyArchive") : t("stickies.empty");

  const boardMenu = [
    {
      label: t("stickies.actions.exportMarkdown"),
      icon: "export" as const,
      onSelect: () => {
        void service.exportBoardMarkdown(currentBoard.id).then((md) => {
          if (md) onExportMarkdown?.(`${currentBoard.name}.md`, md);
        });
      },
    },
    ...(scope === "trash" && visibleNotes.length > 0
      ? [{ label: t("stickies.actions.emptyTrash"), icon: "delete" as const, danger: true, onSelect: () => setConfirmEmptyTrash(true) }]
      : []),
    ...(boards.length > 1
      ? [{ label: t("stickies.deleteBoard"), icon: "delete" as const, danger: true, onSelect: () => setConfirmDeleteBoard(true) }]
      : []),
  ];

  return (
    <div data-testid="stickies-view" className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--c-border)] pb-3">
        <div className="flex items-center gap-2">
          <Icon name="stickyNote" size={20} />
          <h1 className="text-[length:var(--text-h2-size)] font-bold text-[var(--c-text)]">{currentBoard.name}</h1>
        </div>
        {boards.length > 1 && (
          <ChoiceMenu
            label={t("stickies.quick.board")}
            value={currentBoard.id}
            onChange={onSelectBoard}
            options={boards.map((b) => ({ value: b.id, label: b.name }))}
          />
        )}
        <Segmented
          compact
          label={t("stickies.views.grid")}
          value={currentBoard.viewMode}
          onChange={(v) => void service.setBoardViewMode(currentBoard.id, boardViewModeOf(v)).then(reload)}
          options={[
            { value: "grid", label: t("stickies.views.grid") },
            { value: "canvas", label: t("stickies.views.canvas") },
          ]}
        />
        <Segmented
          compact
          label={t("stickies.scope.active")}
          value={scope}
          onChange={(v) => setScope(v as Scope)}
          options={[
            { value: "active", label: t("stickies.scope.active") },
            { value: "archive", label: t("stickies.scope.archive") },
            { value: "trash", label: t("stickies.scope.trash") },
          ]}
        />
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setScope("active");
              void service.createNote(currentBoard.id, { color: (colorFilter as StickyColor) || "yellow" }).then(reload);
            }}
          >
            <Icon name="create" size={14} /> {t("stickies.newNote")}
          </Button>
          <Menu label={t("stickies.actions.more")} items={boardMenu} />
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <TextField label={t("stickies.filter.search")} value={query} onChange={setQuery} placeholder={t("stickies.filter.search")} />
        </div>
        <ChoiceMenu
          label={t("stickies.actions.color")}
          value={colorFilter}
          onChange={setColorFilter}
          options={[
            { value: "", label: t("stickies.filter.allColors") },
            ...STICKY_COLORS.map((c) => ({ value: c, label: t(`stickies.colors.${c}`) })),
          ]}
        />
        {allTags.length > 0 && (
          <ChoiceMenu
            label={t("stickies.filter.allTags")}
            value={tagFilter}
            onChange={setTagFilter}
            options={[
              { value: "", label: t("stickies.filter.allTags") },
              ...allTags.map((tg) => ({ value: tg, label: `#${tg}` })),
            ]}
          />
        )}
      </div>

      {visibleNotes.length === 0 ? (
        <EmptyState title={emptyText} icon="stickyNote" />
      ) : viewMode === "canvas" ? (
        <StickyCanvas
          notes={visibleNotes}
          groups={groups}
          actions={actions}
          onMoveNote={(id, x, y) => void service.updateNote(id, { x, y }).then(reload)}
          onResizeNote={(id, width, height) => void service.updateNote(id, { width, height }).then(reload)}
          onMoveGroup={(id, x, y) => void service.updateGroup(currentBoard.id, id, { x, y }).then(reload)}
          onRenameGroup={(id, title) => void service.updateGroup(currentBoard.id, id, { title }).then(reload)}
          onDeleteGroup={(id) => void service.deleteGroup(id).then(reload)}
          onCreateGroup={() => void service.createGroup(currentBoard.id, t("stickies.canvas.groupTitle")).then(reload)}
        />
      ) : (
        <StickyGrid
          notes={visibleNotes}
          actions={actions}
          reorderable={scope === "active" && !query && !colorFilter && !tagFilter}
          onReorder={(ids) => void service.reorderNotes(currentBoard.id, ids).then(reload)}
        />
      )}

      <StickyDetailDialog
        note={expanded}
        onClose={() => setExpanded(null)}
        onSave={(id, patch) => void service.updateNote(id, patch).then(reload)}
      />

      <ConfirmDialog
        open={confirmDeleteId !== null}
        onOpenChange={(o) => { if (!o) setConfirmDeleteId(null); }}
        title={t("stickies.actions.deleteForever")}
        description={t("stickies.actions.deleteForeverConfirm")}
        confirmLabel={t("stickies.actions.deleteForever")}
        cancelLabel={t("stickies.quick.cancel")}
        onConfirm={() => {
          const id = confirmDeleteId;
          setConfirmDeleteId(null);
          if (id) void service.deleteNotePermanently(id).then(reload);
        }}
      />

      <ConfirmDialog
        open={confirmEmptyTrash}
        onOpenChange={setConfirmEmptyTrash}
        title={t("stickies.actions.emptyTrash")}
        description={t("stickies.actions.emptyTrashConfirm")}
        confirmLabel={t("stickies.actions.emptyTrash")}
        cancelLabel={t("stickies.quick.cancel")}
        onConfirm={() => {
          setConfirmEmptyTrash(false);
          void service.emptyTrash(currentBoard.id).then(reload);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteBoard}
        onOpenChange={setConfirmDeleteBoard}
        title={t("stickies.deleteBoard")}
        description={t("stickies.deleteBoardConfirm", { name: currentBoard.name })}
        confirmLabel={t("stickies.deleteBoard")}
        cancelLabel={t("stickies.quick.cancel")}
        onConfirm={() => {
          setConfirmDeleteBoard(false);
          void service.deleteBoard(currentBoard.id).then(() => {
            onBoardsChanged?.();
            void reload();
          });
        }}
      />
    </div>
  );
}
