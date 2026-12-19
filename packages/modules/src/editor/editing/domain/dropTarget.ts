/** Rectángulo vertical del contenido de un bloque en pantalla (sin sus hijos). */
export type BlockRect = { id: string; top: number; bottom: number };
export type DropTarget = { id: string; side: "before" | "after" };

/**
 * RF-7: destino de un bloque arrastrado. `blocks` va ordenado de arriba abajo.
 * Mitad superior de un bloque → `before`; mitad inferior → `after`; un hueco entre bloques cae antes del siguiente.
 */
export function dropTarget(clientY: number, blocks: readonly BlockRect[]): DropTarget | null {
  for (const b of blocks) {
    if (clientY < b.top) return { id: b.id, side: "before" };
    if (clientY <= b.bottom) return { id: b.id, side: clientY < (b.top + b.bottom) / 2 ? "before" : "after" };
  }
  const last = blocks.at(-1);
  return last ? { id: last.id, side: "after" } : null;
}
