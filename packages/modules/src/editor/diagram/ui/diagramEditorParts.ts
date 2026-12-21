import "@xyflow/react/dist/style.css";
import { useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { type Attached, type Diagram, type Point } from "@vnote/modules/content";

// Tipos y utilidades del editor de diagramas (spec 013, T-010: movido sin cambios desde DiagramEditor.tsx).
/**
 * Los tiradores de redimensión de las esquinas coinciden con los anclajes de las esquinas: se desplazan 14 px (en cada eje) hacia afuera, fuera del área activa del anclaje para que ambos
 * se puedan usar. (Los lados conservan su línea de arrastre; el área activa de un anclaje manda cerca de su punto.)
 */
export const RESIZE_CORNER_CSS = [
  ".vn-diagram .react-flow__node:focus,.vn-diagram .react-flow__node:focus-visible,.vn-diagram .react-flow__node.selected{outline:none;box-shadow:none}",
  ".vn-diagram .react-flow__resize-control.handle.top.left{translate:-14px -14px}",
  ".vn-diagram .react-flow__resize-control.handle.top.right{translate:14px -14px}",
  ".vn-diagram .react-flow__resize-control.handle.bottom.left{translate:-14px 14px}",
  ".vn-diagram .react-flow__resize-control.handle.bottom.right{translate:14px 14px}",
].join("");

/** Gesto en curso: crear un conector desde un anclaje o mover un extremo de uno existente. Se confirma (un solo paso) al soltar. */
export type Drag =
  | { kind: "new"; from: Attached; point: Point }
  | { kind: "end"; edgeId: string; end: "from" | "to"; point: Point }
  /** Ajuste del trazado de un conector (tramo, curvatura o punto de control): `apply` calcula el diagrama para cada posición del puntero. */
  | { kind: "edit"; edgeId: string; point: Point; apply: (d: Diagram, p: Point) => Diagram };

/** Funciones con identidad estable que siempre llaman a la versión más reciente: permite memorizar capas hijas sin perder datos nuevos. */
export function useLatest<T extends Record<string, (...args: never[]) => unknown>>(fns: T): T {
  const ref = useRef(fns); ref.current = fns;
  return useMemo(() => Object.fromEntries(Object.keys(fns).map((k) => [k, (...args: never[]) => (ref.current[k] as (...a: never[]) => unknown)(...args)])) as T, []); // eslint-disable-line react-hooks/exhaustive-deps
}
