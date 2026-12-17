export const GRID_SNAP = 16;
export const MIN_STICKY_WIDTH = 180;
export const MIN_STICKY_HEIGHT = 120;
export const MAX_STICKY_WIDTH = 720;
export const MAX_STICKY_HEIGHT = 720;

/** Ajusta una coordenada o dimensión al múltiplo más cercano de la rejilla si `enabled` es true. */
export function snapToGrid(value: number, step = GRID_SNAP, enabled = true): number {
  if (!enabled || step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

/** Limita el tamaño de un post-it en lienzo libre dentro de los márgenes permitidos. */
export function clampStickySize(width: number, height: number): { width: number; height: number } {
  return {
    width: Math.min(MAX_STICKY_WIDTH, Math.max(MIN_STICKY_WIDTH, Math.round(width))),
    height: Math.min(MAX_STICKY_HEIGHT, Math.max(MIN_STICKY_HEIGHT, Math.round(height))),
  };
}

/** Mantiene las coordenadas del lienzo en valores no negativos. */
export function clampStickyPosition(x: number, y: number): { x: number; y: number } {
  return { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) };
}

/** Reordena una lista de IDs moviendo `fromId` a la posición de `toId`. */
export function reorderGridIds(ids: readonly string[], fromId: string, toId: string): string[] {
  const fromIdx = ids.indexOf(fromId);
  const toIdx = ids.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved!);
  return next;
}

/** Calcula una posición inicial escalonada en el lienzo para evitar apilar notas nuevas en el mismo punto. */
export function nextFreeCanvasPosition(existing: readonly { x: number; y: number }[]): { x: number; y: number } {
  const base = 40;
  const offset = 32;
  let x = base;
  let y = base;
  const occupied = (px: number, py: number) => existing.some((p) => Math.abs(p.x - px) < 20 && Math.abs(p.y - py) < 20);
  let tries = 0;
  while (occupied(x, y) && tries < 24) {
    x += offset;
    y += offset;
    if (y > 400) {
      y = base;
      x += 200;
    }
    tries++;
  }
  return { x, y };
}
