import { useRef, useState, type KeyboardEvent } from "react";
import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragMoveEvent } from "@dnd-kit/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslation } from "react-i18next";
import { isUntitled, parseIcon, type PageNode } from "@vnote/modules/content";
import { flattenTree, type TreeRow } from "./flatten";
import { dropTarget, zoneAt, type DropTarget, type Zone } from "./dropTarget";
import { ContextMenu, Icon, PlainButton, Tooltip, type ContextMenuItem } from "@vnote/shared/design";
import { treeIndent } from "@vnote/modules/settings/ui";

export type PageTreeProps = {
  nodes: readonly PageNode[];
  expanded: ReadonlySet<string>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  /** Si se da, las filas se pueden arrastrar: mueve `id` bajo `parentId`, después de `afterId` (null = al inicio, undefined = al final). */
  onMove?: (id: string, target: DropTarget) => void;
  /** Alto del área desplazable en píxeles (por defecto llena el contenedor). */
  height?: number;
  rowHeight?: number;
  /** Acción de la fila (aparece al pasar el cursor o con foco, sin mover el texto): crear una subpágina. */
  onCreateChild?: (parentId: string) => void;
  /** Opciones del clic derecho (o tecla Menú) sobre una fila. Sin esta función, o sin ítems, no hay menú. */
  contextItems?: (node: PageNode) => readonly ContextMenuItem[];
};

export function PageTree({ nodes, expanded, selectedId, onSelect, onToggle, onMove, onCreateChild, contextItems, height = 600, rowHeight = 32 }: PageTreeProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const rows = flattenTree(nodes, expanded);
  const [hint, setHint] = useState<{ id: string; zone: Zone } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const hintFrom = (e: DragMoveEvent): { id: string; zone: Zone } | null => {
    const over = e.over;
    const start = e.activatorEvent as PointerEvent | undefined;
    if (!over || !start) return null;
    return { id: String(over.id), zone: zoneAt(over.rect.top, start.clientY + e.delta.y, over.rect.height) };
  };
  const onDragEnd = (e: DragMoveEvent) => {
    const h = hintFrom(e);
    setHint(null);
    if (!h || !onMove) return;
    const target = dropTarget(rows, String(e.active.id), h.id, h.zone);
    if (target) onMove(String(e.active.id), target);
  };

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => ref.current,
    estimateSize: () => rowHeight,
    overscan: 8,
    initialRect: { width: 280, height },
    // En entornos sin layout (pruebas) el elemento mide 0: se usa el alto indicado.
    observeElementRect: (instance, cb) => {
      const el = instance.scrollElement;
      const measure = () => cb({ width: el?.clientWidth || 280, height: el?.clientHeight || height });
      measure();
      if (typeof ResizeObserver === "undefined" || !el) return () => {};
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    },
  });

  const title = (r: (typeof rows)[number]) => (isUntitled(r.node.page.title) ? t("app.untitled") : r.node.page.title);
  const selectedIndex = rows.findIndex((r) => r.node.page.id === selectedId);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!rows.length) return;
    const i = selectedIndex === -1 ? 0 : selectedIndex;
    const cur = rows[i]!;
    const go = (idx: number) => onSelect(rows[Math.min(rows.length - 1, Math.max(0, idx))]!.node.page.id);
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); go(i + 1); break;
      case "ArrowUp": e.preventDefault(); go(i - 1); break;
      case "Home": e.preventDefault(); go(0); break;
      case "End": e.preventDefault(); go(rows.length - 1); break;
      case "ArrowRight":
        e.preventDefault();
        if (cur.hasChildren && !cur.expanded) onToggle(cur.node.page.id);
        else if (cur.expanded) go(i + 1);
        break;
      case "ArrowLeft":
        e.preventDefault();
        if (cur.expanded) onToggle(cur.node.page.id);
        else if (cur.parentId) onSelect(cur.parentId);
        break;
      case "Enter": e.preventDefault(); onSelect(cur.node.page.id); break;
    }
  };

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragMove={(e) => setHint(hintFrom(e))} onDragEnd={onDragEnd} onDragCancel={() => setHint(null)}>
    <div
      ref={ref}
      role="tree"
      aria-label={t("sidebar.pages")}
      aria-activedescendant={selectedId ? `ti-${selectedId}` : undefined}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{ height, maxHeight: "100%", overflow: "auto", position: "relative" }}
    >
      <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
        {virtualizer.getVirtualItems().map((v) => {
          const r = rows[v.index]!;
          const id = r.node.page.id;
          const selected = id === selectedId;
          return (
            <Row
              key={id}
              menu={contextItems?.(r.node) ?? []}
              row={r}
              label={title(r)}
              selected={selected}
              rowHeight={rowHeight}
              top={v.start}
              draggable={!!onMove}
              hintZone={hint?.id === id ? hint.zone : null}
              onSelect={() => onSelect(id)}
              onToggle={() => onToggle(id)}
              toggleLabel={t("sidebar.toggleSubpages", { title: title(r) })}
              {...(onCreateChild ? { onCreateChild: () => onCreateChild(id), createLabel: t("sidebar.newSubpageIn", { title: title(r) }) } : {})}
            />
          );
        })}
      </div>
    </div>
    </DndContext>
  );
}


/** Ícono de la fila: el emoji que eligió el usuario o, si no hay, el del tipo (página, subpágina, base de datos o tablero). */
function RowIcon({ r }: { r: TreeRow }) {
  const { kind, icon } = r.node.page;
  const custom = parseIcon(icon);
  if (custom?.kind === "emoji") return <span data-row-icon aria-hidden="true" className="w-4 shrink-0 text-center text-[length:var(--text-ui-small-size)] leading-none">{custom.text}</span>;
  const name = kind === "database" ? "database" : kind === "board" ? "board" : r.depth > 0 ? "subpage" : "note";
  return <span data-row-icon aria-hidden="true" className="flex w-4 shrink-0 items-center justify-center text-[var(--c-text-muted)]"><Icon name={name} size={14} /></span>;
}

function Row({ menu, row: r, label, selected, rowHeight, top, draggable, hintZone, onSelect, onToggle, toggleLabel, onCreateChild, createLabel }: {
  menu: readonly ContextMenuItem[]; row: TreeRow; label: string; selected: boolean; rowHeight: number; top: number; draggable: boolean; hintZone: Zone | null;
  onSelect: () => void; onToggle: () => void; toggleLabel: string; onCreateChild?: () => void; createLabel?: string;
}) {
  const id = r.node.page.id;
  const drag = useDraggable({ id, disabled: !draggable });
  const drop = useDroppable({ id });
  const setRef = (el: HTMLElement | null) => { drag.setNodeRef(el); drop.setNodeRef(el); };
  const marker = hintZone === "before" ? "inset 0 2px 0 0 var(--c-accent)" : hintZone === "after" ? "inset 0 -2px 0 0 var(--c-accent)" : hintZone === "inside" ? "inset 0 0 0 2px var(--c-accent)" : undefined;
  return (
    <ContextMenu items={menu}>
    <div
      ref={setRef}
      id={`ti-${id}`}
      role="treeitem"
      aria-label={label}
      aria-level={r.depth + 1}
      aria-selected={selected}
      {...(r.hasChildren ? { "aria-expanded": r.expanded } : {})}
      {...(draggable ? drag.listeners : {})}
      onClick={onSelect}
      className={`group flex cursor-pointer items-center gap-1 rounded-[var(--radius-base)] border-l-2 pr-8 text-[length:var(--text-ui-small-size)] hover:bg-[var(--c-raised)] ${selected ? "border-[var(--c-accent)] bg-[var(--c-raised)] font-medium" : "border-transparent"} ${drag.isDragging ? "opacity-50" : ""}`}
      // `top` y no `transform`: dnd-kit mide los destinos ignorando transformaciones CSS.
      style={{ position: "absolute", top, left: 0, width: "100%", height: rowHeight, paddingLeft: 6 + treeIndent(r.depth), boxShadow: marker, touchAction: "none" }}
    >
      {r.hasChildren ? (
        <PlainButton tabIndex={-1} aria-label={toggleLabel} onClick={(e) => { e.stopPropagation(); onToggle(); }} className="flex w-5 shrink-0 items-center justify-center text-[var(--c-text-muted)]">
          <Icon name={r.expanded ? "collapse" : "expand"} size={14} />
        </PlainButton>
      ) : (
        <span className="w-5 shrink-0" aria-hidden="true" />
      )}
      <RowIcon r={r} />
      <Tooltip label={label}><span data-row-title className="truncate" aria-hidden="true">{label}</span></Tooltip>
      {onCreateChild && (
        <span className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 transition-opacity duration-[var(--motion-fast)] focus-within:opacity-100 group-hover:opacity-100">
          <PlainButton aria-label={createLabel} onClick={(e) => { e.stopPropagation(); onCreateChild(); }} className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--radius-base)] text-[var(--c-text-muted)] hover:bg-[var(--c-card)] hover:text-[var(--c-text)]">
            <Icon name="create" />
          </PlainButton>
        </span>
      )}
    </div>
    </ContextMenu>
  );
}
