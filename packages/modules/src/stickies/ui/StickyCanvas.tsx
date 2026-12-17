import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Icon, IconButton, Input } from "@vnote/shared/design";
import { clampStickyPosition, clampStickySize, GRID_SNAP, snapToGrid } from "../domain/layout";
import type { StickyGroup, StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";

type DragState =
  | { kind: "note-move"; id: string; startX: number; startY: number; origX: number; origY: number }
  | { kind: "note-resize"; id: string; startX: number; startY: number; origW: number; origH: number }
  | { kind: "group-move"; id: string; startX: number; startY: number; origX: number; origY: number }
  | { kind: "pan"; startX: number; startY: number; origX: number; origY: number };

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.15;

/** Lienzo libre 2D para acomodar post-its y grupos con zoom, desplazamiento, snap a rejilla y redimensión. */
export function StickyCanvas({
  notes,
  groups,
  actions,
  onMoveNote,
  onResizeNote,
  onMoveGroup,
  onRenameGroup,
  onDeleteGroup,
  onCreateGroup,
}: {
  notes: readonly StickyNote[];
  groups: readonly StickyGroup[];
  actions: StickyCardActions;
  onMoveNote: (id: string, x: number, y: number) => void;
  onResizeNote: (id: string, width: number, height: number) => void;
  onMoveGroup: (id: string, x: number, y: number) => void;
  onRenameGroup: (id: string, title: string) => void;
  onDeleteGroup: (id: string) => void;
  onCreateGroup: () => void;
}) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snap, setSnap] = useState(true);
  const [preview, setPreview] = useState<Record<string, { x?: number; y?: number; width?: number; height?: number }>>({});
  const dragRef = useRef<DragState | null>(null);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === "pan") {
      setPan({ x: d.origX + (e.clientX - d.startX), y: d.origY + (e.clientY - d.startY) });
      return;
    }
    const dx = (e.clientX - d.startX) / zoom;
    const dy = (e.clientY - d.startY) / zoom;
    if (d.kind === "note-move" || d.kind === "group-move") {
      const pos = clampStickyPosition(snapToGrid(d.origX + dx, GRID_SNAP, snap), snapToGrid(d.origY + dy, GRID_SNAP, snap));
      setPreview((p) => ({ ...p, [d.id]: pos }));
    } else if (d.kind === "note-resize") {
      const size = clampStickySize(snapToGrid(d.origW + dx, GRID_SNAP, snap), snapToGrid(d.origH + dy, GRID_SNAP, snap));
      setPreview((p) => ({ ...p, [d.id]: size }));
    }
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const pv = d.kind !== "pan" ? preview[d.id] : undefined;
    setPreview((p) => {
      if (d.kind === "pan") return p;
      const copy = { ...p };
      delete copy[d.id];
      return copy;
    });
    if (!pv) return;
    if (d.kind === "note-move" && pv.x !== undefined && pv.y !== undefined) onMoveNote(d.id, pv.x, pv.y);
    else if (d.kind === "note-resize" && pv.width !== undefined && pv.height !== undefined) onResizeNote(d.id, pv.width, pv.height);
    else if (d.kind === "group-move" && pv.x !== undefined && pv.y !== undefined) onMoveGroup(d.id, pv.x, pv.y);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant={snap ? "primary" : "secondary"} aria-pressed={snap} onClick={() => setSnap((s) => !s)}>
          <Icon name="snap" size={14} /> {t("stickies.canvas.snap")}
        </Button>
        <Button size="sm" variant="secondary" onClick={onCreateGroup}>
          <Icon name="create" size={14} /> {t("stickies.newGroup")}
        </Button>
        <span className="ml-auto inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-0.5">
          <IconButton icon="zoomOut" label={t("stickies.canvas.zoomOut")} disabled={zoom <= MIN_ZOOM} onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)))} />
          <IconButton icon="fitView" label={t("stickies.canvas.resetZoom")} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} />
          <IconButton icon="zoomIn" label={t("stickies.canvas.zoomIn")} disabled={zoom >= MAX_ZOOM} onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)))} />
        </span>
      </div>

      <div
        data-testid="sticky-canvas"
        className="relative h-[calc(100vh-14rem)] min-h-96 w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)]"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            dragRef.current = { kind: "pan", startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0" }}
          className="relative h-full w-full"
        >
          {groups.map((g) => {
            const pv = preview[g.id];
            const gx = pv?.x ?? g.x;
            const gy = pv?.y ?? g.y;
            return (
              <section
                key={g.id}
                data-testid={`sticky-group-${g.id}`}
                style={{ left: gx, top: gy, width: g.width, height: g.height, backgroundColor: `var(--block-${g.color}-bg)` }}
                className="absolute rounded-[var(--radius-md)] border border-dashed border-[var(--c-border-control)] p-2 opacity-90"
              >
                <div className="flex items-center gap-1">
                  <span
                    className="inline-flex cursor-grab items-center text-[var(--c-text-muted)]"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      dragRef.current = { kind: "group-move", id: g.id, startX: e.clientX, startY: e.clientY, origX: g.x, origY: g.y };
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    }}
                  >
                    <Icon name="drag" size={14} />
                  </span>
                  <Input
                    bare
                    aria-label={t("stickies.canvas.groupTitle")}
                    value={g.title}
                    onChange={(e) => onRenameGroup(g.id, e.target.value)}
                    className="flex-1 bg-transparent text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)] outline-none"
                  />
                  <IconButton icon="close" label={t("stickies.canvas.deleteGroup")} onClick={() => onDeleteGroup(g.id)} />
                </div>
              </section>
            );
          })}

          {notes.map((n) => {
            const pv = preview[n.id];
            const nx = pv?.x ?? n.x;
            const ny = pv?.y ?? n.y;
            const nw = pv?.width ?? n.width;
            const nh = pv?.height ?? n.height;
            return (
              <div
                key={n.id}
                data-testid={`canvas-note-${n.id}`}
                style={{ left: nx, top: ny, width: nw, minHeight: nh }}
                className="absolute"
              >
                <StickyCard
                  note={n}
                  actions={actions}
                  className="h-full"
                  dragHandleProps={{
                    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
                      e.stopPropagation();
                      dragRef.current = { kind: "note-move", id: n.id, startX: e.clientX, startY: e.clientY, origX: n.x, origY: n.y };
                      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                    },
                  }}
                />
                <span
                  role="slider"
                  tabIndex={0}
                  aria-label={t("stickies.canvas.resize")}
                  aria-valuenow={nw}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragRef.current = { kind: "note-resize", id: n.id, startX: e.clientX, startY: e.clientY, origW: n.width, origH: n.height };
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  }}
                  className="absolute bottom-1 right-1 inline-flex h-4 w-4 cursor-move items-center justify-center rounded-[var(--radius-xs)] text-[var(--c-text-muted)] opacity-60 hover:opacity-100"
                >
                  <Icon name="wider" size={14} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
