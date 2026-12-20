import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { DNode, Dir, Shape } from "@vnote/modules/content";
import { Button, IconButton } from "@vnote/shared/design";
import { ShapeGlyph } from "./ShapeGlyph";

const SIDE = 28; // lado del botón en píxeles de pantalla
const OFFSET = 16; // separación del borde de la forma

/** Cuatro botones «+» alrededor de la forma seleccionada: crean y conectan la siguiente forma en esa dirección (spec 017, RF-25). */
export function QuickConnectHandles({ node, zoom, onQuick }: { node: DNode; zoom: number; onQuick: (dir: Dir) => void }) {
  const { t } = useTranslation();
  const k = 1 / Math.max(zoom, 0.01); // el botón mantiene su tamaño en pantalla con cualquier zoom
  const cx = node.x + node.w / 2, cy = node.y + node.h / 2, gap = (SIDE / 2 + OFFSET) * k;
  const at: Record<Dir, { x: number; y: number }> = { n: { x: cx, y: node.y - gap }, s: { x: cx, y: node.y + node.h + gap }, e: { x: node.x + node.w + gap, y: cy }, w: { x: node.x - gap, y: cy } };
  return (
    <div data-quick-connect={node.id} className="absolute left-0 top-0">
      {(["n", "e", "s", "w"] as const).map((dir) => (
        <div key={dir} className="nodrag nopan absolute" style={{ left: at[dir].x, top: at[dir].y, transform: `translate(-50%, -50%) scale(${k})` }}>
          <IconButton icon="create" label={t(`diagram.quickAdd.${dir}`)} data-quick-add={dir} onPointerDown={(e) => e.stopPropagation()} onClick={() => onQuick(dir)} />
        </div>
      ))}
    </div>
  );
}

const PICKER_SHAPES: readonly Shape[] = ["process", "decision", "terminator", "cylinder", "entity", "note"];

/** Mini-selector al soltar un conector en vacío: elige qué forma nace en ese punto (Esc la descarta y deja el extremo libre). */
export function QuickShapePicker({ at, zoom, shapeName, onPick, onDismiss }: { at: { x: number; y: number }; zoom: number; shapeName: (s: Shape) => string; onPick: (s: Shape) => void; onDismiss: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("button")?.focus(); }, []);
  const k = 1 / Math.max(zoom, 0.01);
  return (
    <div ref={ref} role="toolbar" aria-label={t("diagram.quickPicker")} data-quick-picker="" className="nodrag nopan absolute flex gap-1 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-1 shadow-[var(--elevation-2)]"
      style={{ left: at.x, top: at.y, transformOrigin: "top left", transform: `scale(${k})` }}
      onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); onDismiss(); } }}>
      {PICKER_SHAPES.map((s) => (
        <Button key={s} variant="ghost" size="sm" aria-label={shapeName(s)} data-pick-shape={s} onClick={() => onPick(s)}><ShapeGlyph shape={s} /></Button>
      ))}
    </div>
  );
}
