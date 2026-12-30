import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Button, CountBadge, Icon, IconButton, Input, MUTED, cx, stickySurface, stickySurfaceVars } from "@vnote/shared/design";
import {
  clampGroupSize,
  clampStickyPosition,
  clampStickySize,
  findDropGroup,
  GRID_SNAP,
  snapToGrid,
} from "../domain/layout";
import type { StickyColor, StickyGroup, StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";
import { StickyColorPopover } from "./StickyColorPicker";

type DragState =
  | { kind: "note-move"; id: string; startX: number; startY: number; origX: number; origY: number }
  | { kind: "note-resize"; id: string; startX: number; startY: number; origW: number; origH: number }
  | { kind: "group-move"; id: string; startX: number; startY: number; origX: number; origY: number }
  | { kind: "group-resize"; id: string; startX: number; startY: number; origW: number; origH: number }
  | { kind: "pan"; startX: number; startY: number; origX: number; origY: number };

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.15;

/** Lienzo libre 2D para acomodar sticky notes y grupos con encapsulado, redimensión, colapso, selección múltiple y zoom. */
export function StickyCanvas({
  notes,
  groups,
  actions,
  onMoveNote,
  onDropNote,
  onResizeNote,
  onMoveGroup,
  onResizeGroup,
  onToggleCollapseGroup,
  onChangeGroupColor,
  onRenameGroup,
  onDeleteGroup,
  onCreateGroup,
  onGroupSelected,
  onCreateNoteAt,
}: {
  notes: readonly StickyNote[];
  groups: readonly StickyGroup[];
  actions: StickyCardActions;
  onMoveNote: (id: string, x: number, y: number) => void;
  onDropNote?: (id: string, x: number, y: number, targetGroupId: string | null) => void;
  onResizeNote: (id: string, width: number, height: number) => void;
  onMoveGroup: (id: string, x: number, y: number) => void;
  onResizeGroup?: (id: string, width: number, height: number) => void;
  onToggleCollapseGroup?: (id: string, collapsed: boolean) => void;
  onChangeGroupColor?: (id: string, color: StickyColor) => void;
  onRenameGroup: (id: string, title: string) => void;
  onDeleteGroup: (id: string) => void;
  onCreateGroup: () => void;
  onGroupSelected?: (noteIds: string[]) => void;
  onCreateNoteAt?: (x: number, y: number) => void;
}) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snap, setSnap] = useState(true);
  const [preview, setPreview] = useState<Record<string, { x?: number; y?: number; width?: number; height?: number }>>({});
  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null);
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [dragHoverGroupId, setDragHoverGroupId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    const noteIdSet = new Set(notes.map((n) => n.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (noteIdSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [notes]);

  useEffect(() => {
    if (selectedIds.size === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedIds(new Set());
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIds.size]);

  const toggleSelect = (id: string, additive: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(additive ? prev : []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === "pan") {
      setPan({ x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) });
      return;
    }
    const dx = (e.clientX - d.startX) / zoom;
    const dy = (e.clientY - d.startY) / zoom;
    if (d.kind === "note-move") {
      const pos = clampStickyPosition(snapToGrid(d.origX + dx, GRID_SNAP, snap), snapToGrid(d.origY + dy, GRID_SNAP, snap));
      setPreview((p) => ({ ...p, [d.id]: pos }));
      const draggedNote = notes.find((n) => n.id === d.id);
      if (draggedNote) {
        const hover = findDropGroup({ x: pos.x, y: pos.y, width: draggedNote.width, height: draggedNote.height }, groups);
        setDragHoverGroupId(hover);
      }
    } else if (d.kind === "group-move") {
      const pos = clampStickyPosition(snapToGrid(d.origX + dx, GRID_SNAP, snap), snapToGrid(d.origY + dy, GRID_SNAP, snap));
      setPreview((p) => ({ ...p, [d.id]: pos }));
    } else if (d.kind === "note-resize") {
      const size = clampStickySize(snapToGrid(d.origW + dx, GRID_SNAP, snap), snapToGrid(d.origH + dy, GRID_SNAP, snap));
      setPreview((p) => ({ ...p, [d.id]: size }));
    } else if (d.kind === "group-resize") {
      const size = clampGroupSize(snapToGrid(d.origW + dx, GRID_SNAP, snap), snapToGrid(d.origH + dy, GRID_SNAP, snap));
      setPreview((p) => ({ ...p, [d.id]: size }));
    }
  };

  const cancelDrag = () => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    dragRef.current = null;
    setDraggingNoteId(null);
    setDraggingGroupId(null);
    setDragHoverGroupId(null);
    if (d.kind !== "pan") {
      setPreview((p) => {
        const copy = { ...p };
        delete copy[d.id];
        return copy;
      });
    }
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const pv = d.kind !== "pan" ? preview[d.id] : undefined;
    const hoverTarget = dragHoverGroupId;
    setDraggingNoteId(null);
    setDraggingGroupId(null);
    setDragHoverGroupId(null);
    setPreview((p) => {
      if (d.kind === "pan") return p;
      const copy = { ...p };
      delete copy[d.id];
      return copy;
    });
    if (!pv) return;
    if (d.kind === "note-move" && pv.x !== undefined && pv.y !== undefined) {
      if (onDropNote) onDropNote(d.id, pv.x, pv.y, hoverTarget);
      else onMoveNote(d.id, pv.x, pv.y);
    } else if (d.kind === "note-resize" && pv.width !== undefined && pv.height !== undefined) {
      onResizeNote(d.id, pv.width, pv.height);
    } else if (d.kind === "group-move" && pv.x !== undefined && pv.y !== undefined) {
      onMoveGroup(d.id, pv.x, pv.y);
    } else if (d.kind === "group-resize" && pv.width !== undefined && pv.height !== undefined) {
      onResizeGroup?.(d.id, pv.width, pv.height);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onCreateNoteAt) return;
    const target = e.target as HTMLElement;
    if (
      target.closest("[data-testid^='sticky-card-']") ||
      target.closest("[data-testid^='sticky-group-']") ||
      target.closest("[data-canvas-toolbar]")
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const rawX = (e.clientX - rect.left - pan.x) / zoom;
    const rawY = (e.clientY - rect.top - pan.y) / zoom;
    const pos = clampStickyPosition(snapToGrid(rawX, GRID_SNAP, snap), snapToGrid(rawY, GRID_SNAP, snap));
    onCreateNoteAt(pos.x, pos.y);
  };

  const collapsedGroupIds = new Set(groups.filter((g) => g.collapsed).map((g) => g.id));
  const activeGroupDrag = draggingGroupId ? groups.find((g) => g.id === draggingGroupId) : undefined;
  const activeGroupPv = draggingGroupId ? preview[draggingGroupId] : undefined;
  const groupDragDx = activeGroupDrag && activeGroupPv?.x !== undefined ? activeGroupPv.x - activeGroupDrag.x : 0;
  const groupDragDy = activeGroupDrag && activeGroupPv?.y !== undefined ? activeGroupPv.y - activeGroupDrag.y : 0;

  return (
    <div
      data-testid="sticky-canvas"
      className="relative h-[calc(100vh-16rem)] min-h-96 w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-sidebar)]"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasStage !== undefined) {
          e.preventDefault();
          setSelectedIds(new Set());
          dragRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
          try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
        }
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onDoubleClick={handleDoubleClick}
    >
      {/* Indicación sutil cuando el lienzo está vacío */}
      {notes.length === 0 && groups.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
          <div className="flex flex-col items-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--c-border-control)] bg-[var(--c-card)] px-6 py-4 shadow-[var(--elevation-1)]">
            <Icon name="stickyNote" size={24} className="text-[var(--c-accent)]" />
            <p className={MUTED}>{t("stickies.canvas.doubleClickHint")}</p>
          </div>
        </div>
      )}

      <div
        data-canvas-stage=""
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0" }}
        className="relative h-full w-full"
      >
        {groups.map((g) => {
          const pv = preview[g.id];
          const gx = pv?.x ?? g.x;
          const gy = pv?.y ?? g.y;
          const gw = pv?.width ?? g.width;
          const gh = pv?.height ?? g.height;
          const groupNotes = notes.filter((n) => n.groupId === g.id);
          const surface = stickySurface(g.color);
          const isDropTarget = draggingNoteId !== null && dragHoverGroupId === g.id && !g.collapsed;
          const isDimmed = draggingNoteId !== null && dragHoverGroupId !== g.id;

          return (
            <section
              key={g.id}
              data-testid={`sticky-group-${g.id}`}
              data-collapsed={g.collapsed ? "true" : "false"}
              style={{
                left: gx,
                top: gy,
                width: gw,
                height: g.collapsed ? "auto" : gh,
                backgroundColor: "var(--c-card)",
                borderColor: isDropTarget ? "var(--c-accent)" : surface.groupBorderColor,
              }}
              className={cx(
                "group/grp absolute flex flex-col overflow-hidden rounded-[var(--radius-lg)] transition-[opacity,border-color,box-shadow] duration-[var(--motion-base)] motion-reduce:transition-none",
                isDropTarget ? "border-2 shadow-[var(--elevation-2)]" : "border shadow-[var(--elevation-1)]",
                isDimmed && "opacity-55",
              )}
            >
              <header
                style={{ ...(stickySurfaceVars(surface) as CSSProperties), background: surface.groupHeaderBackground, color: surface.textColor }}
                className={cx("flex items-center gap-1 px-2.5 py-1.5", !g.collapsed && "border-b border-[var(--c-border)]")}
              >
                <span
                  className="vn-grab inline-flex h-6 w-6 touch-none select-none items-center justify-center"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setDraggingGroupId(g.id);
                    dragRef.current = { kind: "group-move", id: g.id, startX: e.clientX, startY: e.clientY, origX: g.x, origY: g.y };
                    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
                  }}
                >
                  <Icon name="drag" size={14} />
                </span>
                <IconButton
                  icon={g.collapsed ? "expand" : "collapse"}
                  label={g.collapsed ? t("stickies.canvas.expandGroup") : t("stickies.canvas.collapseGroup")}
                  aria-expanded={!g.collapsed}
                  onClick={() => onToggleCollapseGroup?.(g.id, !g.collapsed)}
                />
                <Input
                  bare
                  aria-label={t("stickies.canvas.groupTitle")}
                  value={g.title}
                  onChange={(e) => onRenameGroup(g.id, e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-[length:var(--text-ui-small-size)] font-semibold"
                />
                <span data-testid={`sticky-group-count-${g.id}`}>
                  <CountBadge value={groupNotes.length} />
                </span>
                <StickyColorPopover
                  label={t("stickies.canvas.groupColor")}
                  value={g.color}
                  onChange={(c) => onChangeGroupColor?.(g.id, c)}
                />
                <IconButton icon="delete" label={t("stickies.canvas.deleteGroup")} onClick={() => onDeleteGroup(g.id)} />
              </header>

              {!g.collapsed && (
                <div style={{ background: surface.groupBodyBackground }} className="relative flex-1">
                  {isDropTarget && (
                    <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--c-border-control)] bg-[var(--c-card)] px-3 py-1 text-[length:var(--text-note-size)] font-medium text-[var(--c-text)] shadow-[var(--elevation-2)]">
                        {t("stickies.canvas.dropToAdd", { group: g.title || t("stickies.canvas.groupTitle") })}
                      </span>
                    </div>
                  )}
                  <span
                    role="separator"
                    data-testid={`sticky-group-resize-${g.id}`}
                    aria-label={t("stickies.canvas.resizeGroup")}
                    className="vn-resize-nwse absolute bottom-1 right-1 flex h-6 w-6 touch-none select-none items-center justify-center rounded-[var(--radius-xs)] text-[var(--c-text-muted)] opacity-0 transition-opacity duration-[var(--motion-fast)] motion-reduce:transition-none group-hover/grp:opacity-100 group-focus-within/grp:opacity-100"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      dragRef.current = { kind: "group-resize", id: g.id, startX: e.clientX, startY: e.clientY, origW: g.width, origH: g.height };
                      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
                    }}
                  >
                    <Icon name="expand" size={14} />
                  </span>
                </div>
              )}
            </section>
          );
        })}

        {notes
          .filter((n) => !n.groupId || !collapsedGroupIds.has(n.groupId))
          .map((n) => {
            const pv = preview[n.id];
            const followsGroup = n.groupId === draggingGroupId;
            const nx = (pv?.x ?? n.x) + (followsGroup ? groupDragDx : 0);
            const ny = (pv?.y ?? n.y) + (followsGroup ? groupDragDy : 0);
            const nw = pv?.width ?? n.width;
            const nh = pv?.height ?? n.height;
            const isDragging = draggingNoteId === n.id || followsGroup;
            return (
              <div
                key={n.id}
                data-testid={`canvas-note-${n.id}`}
                style={{ left: nx, top: ny, width: nw, minHeight: nh }}
                className={cx(
                  "absolute",
                  !isDragging && "transition-[left,top,width,height] duration-[var(--motion-base)] motion-reduce:transition-none",
                )}
              >
                <StickyCard
                  note={n}
                  actions={actions}
                  groups={groups}
                  selected={selectedIds.has(n.id)}
                  selectionActive={selectedIds.size > 0}
                  onToggleSelect={toggleSelect}
                  className="h-full"
                  dragHandleProps={{
                    onPointerDown: (e: React.PointerEvent) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setDraggingNoteId(n.id);
                      dragRef.current = { kind: "note-move", id: n.id, startX: e.clientX, startY: e.clientY, origX: n.x, origY: n.y };
                      try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
                    },
                  }}
                />
                <span
                  role="separator"
                  aria-label={t("stickies.canvas.resize")}
                  className="vn-resize-nwse absolute bottom-1 right-1 flex h-6 w-6 touch-none select-none items-center justify-center rounded-[var(--radius-xs)] text-[var(--c-text-muted)] opacity-0 transition-opacity duration-[var(--motion-fast)] motion-reduce:transition-none hover:opacity-100"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    dragRef.current = { kind: "note-resize", id: n.id, startX: e.clientX, startY: e.clientY, origW: n.width, origH: n.height };
                    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* captura sintética */ }
                  }}
                >
                  <Icon name="expand" size={14} />
                </span>
              </div>
            );
          })}
      </div>

      {/* Barra flotante compacta abajo a la derecha */}
      <div
        data-canvas-toolbar
        className="absolute bottom-3 right-3 z-[var(--z-sticky)] flex flex-wrap items-center gap-1.5 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-1.5 shadow-[var(--elevation-2)]"
      >
        <Button size="sm" variant={snap ? "primary" : "ghost"} aria-pressed={snap} onClick={() => setSnap((s) => !s)}>
          <Icon name="snap" size={14} /> {t("stickies.canvas.snap")}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCreateGroup}>
          <Icon name="create" size={14} /> {t("stickies.newGroup")}
        </Button>
        {selectedIds.size > 0 && onGroupSelected && (
          <>
            <span className="h-4 w-px bg-[var(--c-border)]" aria-hidden="true" />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                onGroupSelected([...selectedIds]);
                setSelectedIds(new Set());
              }}
            >
              <Icon name="folder" size={14} /> {t("stickies.canvas.groupSelected")} ({selectedIds.size})
            </Button>
            <IconButton
              icon="close"
              label={t("stickies.canvas.clearSelection")}
              onClick={() => setSelectedIds(new Set())}
            />
          </>
        )}
        <span className="h-4 w-px bg-[var(--c-border)]" aria-hidden="true" />
        <IconButton icon="zoomOut" label={t("stickies.canvas.zoomOut")} disabled={zoom <= MIN_ZOOM} onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)))} />
        <IconButton icon="fitView" label={t("stickies.canvas.resetZoom")} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} />
        <IconButton icon="zoomIn" label={t("stickies.canvas.zoomIn")} disabled={zoom >= MAX_ZOOM} onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)))} />
      </div>
    </div>
  );
}
