import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  ChoiceMenu,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  Input,
  Menu,
  Segmented,
  TextField,
} from "@vnote/shared/design";
import {
  boardViewModeOf,
  DEFAULT_NEW_NOTE_COLOR,
  type BoardViewMode,
  type StickyBoard,
  type StickyColor,
  type StickyGroup,
  type StickyNote,
} from "../domain/types";
import type { StickyService } from "../application/stickyService";
import { StickyCanvas } from "./StickyCanvas";
import type { StickyCardActions } from "./StickyCard";
import { StickyColorFilter } from "./StickyColorPicker";
import { StickyComposer } from "./StickyComposer";
import { StickyConvertDialog } from "./StickyConvertDialog";
import { StickyDetailDialog } from "./StickyDetailDialog";
import { StickyGrid } from "./StickyGrid";
import type { LinkablePage } from "./StickyPageLinkPicker";

type Scope = "active" | "archive" | "trash";

/**
 * Vista principal de Sticky notes:
 * - Cabecera limpia en 2 niveles (título, selector/gestión de tableros, pestañas, vista y filtros de color en 1 clic).
 * - Barra rápida de creación estilo Google Keep.
 * - Edición en modal centrado con autoguardado, conversión a página/subpágina y enlaces buscables.
 */
export function StickiesView({
  service,
  activeBoardId,
  initialNoteId,
  onInitialNoteHandled,
  availablePages = [],
  onSelectBoard,
  onBoardsChanged,
  onConvertToPage,
  onOpenPageLink,
  onCreateLinkedPage,
  onNotify,
  onExportMarkdown,
}: {
  service: StickyService;
  activeBoardId: string | null;
  initialNoteId?: string | null;
  onInitialNoteHandled?: () => void;
  availablePages?: readonly LinkablePage[];
  onSelectBoard: (id: string) => void;
  onBoardsChanged?: () => void;
  onConvertToPage: (title: string, markdown: string, parentId?: string | null) => Promise<string>;
  onOpenPageLink?: (title: string) => Promise<boolean> | boolean | void;
  onCreateLinkedPage?: (title: string) => Promise<string | null> | void;
  onNotify?: (message: string, undo?: () => void) => void;
  onExportMarkdown?: (filename: string, markdown: string) => void;
}) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<StickyBoard[]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [groups, setGroups] = useState<StickyGroup[]>([]);
  const [scope, setScope] = useState<Scope>("active");
  const [query, setQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<StickyColor | "">("");
  const [tagFilter, setTagFilter] = useState<string>("");
  const [expanded, setExpanded] = useState<StickyNote | null>(null);
  const [convertingNoteId, setConvertingNoteId] = useState<string | null>(null);
  const [missingLinkTitle, setMissingLinkTitle] = useState<string | null>(null);
  const [boardDialog, setBoardDialog] = useState<"create" | "rename" | null>(null);
  const [boardDraft, setBoardDraft] = useState("");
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
    if (g.length > 0) {
      const finalNotes = await service.reconcileBoardGroups(target.id);
      setNotes(finalNotes);
      setGroups(await service.listGroups(target.id));
    } else {
      setNotes(n);
      setGroups(g);
    }
  }, [service, activeBoardId, onSelectBoard, onBoardsChanged, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Si se llegó desde Ctrl+K / Etiquetas / Recordatorios / Página con un noteId específico, abrir directamente su modal.
  useEffect(() => {
    if (!initialNoteId || notes.length === 0) return;
    const match = notes.find((n) => n.id === initialNoteId);
    if (match) {
      if (match.archived) setScope("archive");
      else if (match.trashedAt !== null) setScope("trash");
      else setScope("active");
      setExpanded(match);
      onInitialNoteHandled?.();
    }
  }, [initialNoteId, notes, onInitialNoteHandled]);

  const scopedNotes = useMemo(
    () =>
      notes.filter((n) => {
        if (scope === "trash") return n.trashedAt !== null;
        if (scope === "archive") return n.trashedAt === null && n.archived;
        return n.trashedAt === null && !n.archived;
      }),
    [notes, scope],
  );

  const usedColors = useMemo(() => {
    const seen = new Set<StickyColor>();
    for (const n of scopedNotes) seen.add(n.color);
    return [...seen];
  }, [scopedNotes]);

  useEffect(() => {
    if (colorFilter && !usedColors.includes(colorFilter)) {
      setColorFilter("");
    }
  }, [colorFilter, usedColors]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) for (const tag of n.tags) set.add(tag);
    return [...set].sort();
  }, [notes]);

  const hasFilters = Boolean(query.trim() || colorFilter || tagFilter);

  const clearFilters = () => {
    setQuery("");
    setColorFilter("");
    setTagFilter("");
  };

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

  const handleOpenPageLink = (title: string) => {
    if (!onOpenPageLink) return;
    void Promise.resolve(onOpenPageLink(title)).then((openedOk) => {
      if (openedOk === false && onCreateLinkedPage) {
        setMissingLinkTitle(title);
      }
    });
  };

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
    onConvertToPage: (id) => setConvertingNoteId(id),
    onExportMarkdown: (id) => {
      void service.exportNoteMarkdown(id).then((md) => {
        if (md) onExportMarkdown?.(`sticky-note-${id}.md`, md);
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
    onAssignGroup: (noteId, groupId) => void service.assignNoteToGroup(noteId, groupId).then(reload),
    onTagClick: (tag) => setTagFilter((prev) => (prev === tag ? "" : tag)),
    ...(onOpenPageLink ? { onOpenPageLink: handleOpenPageLink } : {}),
  };

  if (!currentBoard) return null;

  const viewMode: BoardViewMode = scope === "active" ? currentBoard.viewMode : "grid";
  const emptyText = hasFilters
    ? t("stickies.emptyFiltered")
    : scope === "trash"
      ? t("stickies.emptyTrash")
      : scope === "archive"
        ? t("stickies.emptyArchive")
        : t("stickies.empty");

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

  const submitBoardDialog = async () => {
    const clean = boardDraft.trim();
    if (!clean) return;
    if (boardDialog === "create") {
      const created = await service.createBoard(clean, "grid");
      onSelectBoard(created.id);
      onBoardsChanged?.();
    } else if (boardDialog === "rename") {
      await service.renameBoard(currentBoard.id, clean);
      onBoardsChanged?.();
    }
    setBoardDialog(null);
    setBoardDraft("");
    await reload();
  };

  return (
    <div data-testid="stickies-view" className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 py-6">
      {/* Nivel 1: título, selector/gestión de tableros, alcance, vista y acciones del tablero */}
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--c-border)] pb-3.5">
        <div className="flex items-center gap-2">
          <Icon name="stickyNote" size={20} className="text-[var(--c-accent)]" />
          <h1 className="text-[length:var(--text-h2-size)] font-bold text-[var(--c-text)]">
            {t("stickies.title")}
          </h1>
        </div>

        <div className="flex items-center gap-1">
          <ChoiceMenu
            label={t("stickies.boards.select")}
            value={currentBoard.id}
            onChange={onSelectBoard}
            options={boards.map((b) => ({ value: b.id, label: b.name }))}
          />
          <IconButton
            icon="create"
            label={t("stickies.boards.create")}
            onClick={() => {
              setBoardDraft("");
              setBoardDialog("create");
            }}
          />
          <IconButton
            icon="edit"
            label={t("stickies.boards.rename")}
            onClick={() => {
              setBoardDraft(currentBoard.name);
              setBoardDialog("rename");
            }}
          />
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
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
          {scope === "active" && (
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
          )}
          <Menu label={t("stickies.actions.more")} items={boardMenu} />
        </div>
      </header>

      {/* Nivel 2: buscador limpio con ícono + bolitas de color clicables + etiquetas */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex min-w-52 flex-1 items-center">
          <span className="pointer-events-none absolute left-3 text-[var(--c-text-muted)]">
            <Icon name="search" size={14} />
          </span>
          <Input
            aria-label={t("stickies.filter.search")}
            placeholder={t("stickies.filter.search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-8"
          />
        </div>

        <StickyColorFilter usedColors={usedColors} value={colorFilter} onChange={setColorFilter} />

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

        {hasFilters && (
          <Button size="sm" variant="ghost" onClick={clearFilters}>
            {t("stickies.filter.clear")}
          </Button>
        )}
      </div>

      {/* Barra rápida estilo Google Keep para crear una sticky note al vuelo */}
      {scope === "active" && (
        <StickyComposer
          defaultColor={colorFilter || DEFAULT_NEW_NOTE_COLOR}
          pages={availablePages}
          onCreate={(input) => {
            void service.createNote(currentBoard.id, input).then(reload);
          }}
          {...(onCreateLinkedPage ? { onCreateLinkedPage } : {})}
        />
      )}

      {/* Contenido: Lienzo libre (visible incluso vacío) o Cuadrícula */}
      {viewMode === "canvas" ? (
        <StickyCanvas
          notes={visibleNotes}
          groups={groups}
          actions={actions}
          onMoveNote={(id, x, y) => void service.updateNote(id, { x, y }).then(reload)}
          onDropNote={(id, x, y, targetGroupId) => void service.moveNoteToPosition(id, x, y, targetGroupId).then(reload)}
          onResizeNote={(id, width, height) => void service.updateNote(id, { width, height }).then(reload)}
          onMoveGroup={(id, x, y) => void service.moveGroup(currentBoard.id, id, x, y).then(reload)}
          onResizeGroup={(id, width, height) => void service.resizeGroup(currentBoard.id, id, width, height).then(reload)}
          onToggleCollapseGroup={(id, collapsed) => void service.setGroupCollapsed(currentBoard.id, id, collapsed).then(reload)}
          onChangeGroupColor={(id, color) => void service.updateGroup(currentBoard.id, id, { color }).then(reload)}
          onRenameGroup={(id, title) => void service.updateGroup(currentBoard.id, id, { title }).then(reload)}
          onDeleteGroup={(id) => void service.deleteGroup(id).then(reload)}
          onCreateGroup={() => void service.createGroup(currentBoard.id, t("stickies.canvas.groupTitle")).then(reload)}
          onGroupSelected={(noteIds) => void service.groupNotes(currentBoard.id, noteIds, t("stickies.canvas.groupTitle")).then(reload)}
          onCreateNoteAt={(x, y) => {
            void service
              .createNote(currentBoard.id, { color: colorFilter || DEFAULT_NEW_NOTE_COLOR, x, y })
              .then(async (created) => {
                await reload();
                setExpanded(created);
              });
          }}
        />
      ) : visibleNotes.length === 0 ? (
        <EmptyState
          title={emptyText}
          icon="stickyNote"
          {...(!hasFilters && scope === "active" ? { description: t("stickies.emptyHint") } : {})}
          {...(hasFilters ? { action: <Button size="sm" variant="secondary" onClick={clearFilters}>{t("stickies.filter.clear")}</Button> } : {})}
        />
      ) : (
        <StickyGrid
          notes={visibleNotes}
          groups={scope === "active" ? groups : []}
          hasFilters={hasFilters}
          actions={actions}
          reorderable={scope === "active" && !hasFilters}
          onReorder={(ids) => void service.reorderNotes(currentBoard.id, ids).then(reload)}
        />
      )}

      {/* Modal de edición centrado con autoguardado */}
      <StickyDetailDialog
        note={expanded}
        pages={availablePages}
        onClose={() => setExpanded(null)}
        onSave={(id, patch) => void service.updateNote(id, patch).then(reload)}
        onPin={(id, pinned) => void service.setPinned(id, pinned).then(reload)}
        onArchive={(id, archived) => void service.setArchived(id, archived).then(reload)}
        {...(onCreateLinkedPage ? { onCreateLinkedPage } : {})}
      />

      {/* Diálogo para convertir en página raíz o subpágina */}
      <StickyConvertDialog
        open={convertingNoteId !== null}
        pages={availablePages}
        onClose={() => setConvertingNoteId(null)}
        onConfirm={({ parentId, archiveOriginal }) => {
          const targetId = convertingNoteId;
          if (!targetId) return;
          void service
            .convertToPage(targetId, (title, markdown) => onConvertToPage(title, markdown, parentId))
            .then(async (pid) => {
              if (pid) {
                if (archiveOriginal) await service.setArchived(targetId, true);
                await reload();
                onNotify?.(t("stickies.actions.converted"));
              }
            });
        }}
      />

      {/* Diálogo para crear o renombrar tablero */}
      <Dialog
        open={boardDialog !== null}
        onOpenChange={(o) => { if (!o) setBoardDialog(null); }}
        title={boardDialog === "rename" ? t("stickies.boards.rename") : t("stickies.boards.create")}
        size="s"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBoardDialog(null)}>{t("stickies.quick.cancel")}</Button>
            <Button variant="primary" onClick={() => void submitBoardDialog()}>
              {boardDialog === "rename" ? t("stickies.boards.saveAction") : t("stickies.boards.createAction")}
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitBoardDialog();
          }}
        >
          <TextField
            label={t("stickies.boardName")}
            placeholder={t("stickies.boards.namePlaceholder")}
            value={boardDraft}
            onChange={setBoardDraft}
          />
        </form>
      </Dialog>

      {/* Confirmación para crear página faltante al hacer clic en [[Página]] */}
      <ConfirmDialog
        open={missingLinkTitle !== null}
        onOpenChange={(o) => { if (!o) setMissingLinkTitle(null); }}
        title={t("stickies.link.createMissing", { title: missingLinkTitle ?? "" })}
        description={t("stickies.link.openMissingPrompt", { title: missingLinkTitle ?? "" })}
        confirmLabel={t("stickies.boards.createAction")}
        cancelLabel={t("stickies.quick.cancel")}
        onConfirm={() => {
          const title = missingLinkTitle;
          setMissingLinkTitle(null);
          if (title && onCreateLinkedPage) {
            void Promise.resolve(onCreateLinkedPage(title));
          }
        }}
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
