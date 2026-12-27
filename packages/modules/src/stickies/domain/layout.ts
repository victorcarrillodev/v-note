export const GRID_SNAP = 16;
export const MIN_STICKY_WIDTH = 180;
export const MIN_STICKY_HEIGHT = 120;
export const MAX_STICKY_WIDTH = 720;
export const MAX_STICKY_HEIGHT = 720;

export const GROUP_HEADER_HEIGHT = 44;
export const GROUP_PADDING = 16;
export const MIN_GROUP_WIDTH = 260;
export const MIN_GROUP_HEIGHT = 180;
export const MAX_GROUP_WIDTH = 2400;
export const MAX_GROUP_HEIGHT = 2400;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GroupRect extends Rect {
  id: string;
  collapsed?: boolean;
}

export interface NoteRect extends Rect {
  id: string;
  groupId: string | null;
}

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

/** Limita el tamaño de un grupo dentro de los márgenes permitidos. */
export function clampGroupSize(width: number, height: number): { width: number; height: number } {
  return {
    width: Math.min(MAX_GROUP_WIDTH, Math.max(MIN_GROUP_WIDTH, Math.round(width))),
    height: Math.min(MAX_GROUP_HEIGHT, Math.max(MIN_GROUP_HEIGHT, Math.round(height))),
  };
}

/** Devuelve el ID del último grupo no colapsado que solapa con `noteRect`, o `null`. */
export function findDropGroup(noteRect: Rect, groups: readonly GroupRect[]): string | null {
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]!;
    if (g.collapsed) continue;
    const overlaps =
      noteRect.x < g.x + g.width &&
      noteRect.x + noteRect.width > g.x &&
      noteRect.y < g.y + g.height &&
      noteRect.y + noteRect.height > g.y;
    if (overlaps) return g.id;
  }
  return null;
}

/** Mueve un grupo y todas sus notas miembro conservando el offset relativo y sin coordenadas negativas. */
export function moveGroupWithNotes<G extends GroupRect, N extends NoteRect>(
  group: G,
  dx: number,
  dy: number,
  notes: readonly N[],
): { group: G; notes: N[] } {
  const nextGroupPos = clampStickyPosition(group.x + dx, group.y + dy);
  const actualDx = nextGroupPos.x - group.x;
  const actualDy = nextGroupPos.y - group.y;
  return {
    group: { ...group, x: nextGroupPos.x, y: nextGroupPos.y },
    notes: notes.map((n) =>
      n.groupId === group.id
        ? { ...n, x: Math.max(0, Math.round(n.x + actualDx)), y: Math.max(0, Math.round(n.y + actualDy)) }
        : n,
    ),
  };
}

/** Hace crecer el grupo si alguna nota miembro rebasa su área; nunca encoge solo. */
export function expandGroupToFit<G extends GroupRect>(group: G, notes: readonly NoteRect[]): G {
  const members = notes.filter((n) => n.groupId === group.id);
  if (members.length === 0) return group;
  const needRight = Math.max(group.x + group.width, ...members.map((n) => n.x + n.width + GROUP_PADDING));
  const needBottom = Math.max(group.y + group.height, ...members.map((n) => n.y + n.height + GROUP_PADDING));
  const width = Math.min(MAX_GROUP_WIDTH, Math.max(group.width, Math.round(needRight - group.x)));
  const height = Math.min(MAX_GROUP_HEIGHT, Math.max(group.height, Math.round(needBottom - group.y)));
  if (width === group.width && height === group.height) return group;
  return { ...group, width, height };
}

/** Mantiene una nota dentro del área interior de su grupo respetando cabecera y relleno. */
export function clampNoteToGroup(note: Rect, group: Rect): { x: number; y: number } {
  const minX = group.x + GROUP_PADDING;
  const minY = group.y + GROUP_HEADER_HEIGHT;
  const maxX = Math.max(minX, group.x + group.width - note.width - GROUP_PADDING);
  const maxY = Math.max(minY, group.y + group.height - note.height - GROUP_PADDING);
  return {
    x: Math.min(maxX, Math.max(minX, Math.round(note.x))),
    y: Math.min(maxY, Math.max(minY, Math.round(note.y))),
  };
}

/** Calcula el rectángulo envolvente de un grupo para una selección de notas. */
export function boundsForSelection(notes: readonly Rect[]): Rect {
  if (notes.length === 0) return { x: 0, y: 0, width: MIN_GROUP_WIDTH, height: MIN_GROUP_HEIGHT };
  const minX = Math.min(...notes.map((n) => n.x));
  const minY = Math.min(...notes.map((n) => n.y));
  const maxX = Math.max(...notes.map((n) => n.x + n.width));
  const maxY = Math.max(...notes.map((n) => n.y + n.height));
  const x = Math.max(0, Math.round(minX - GROUP_PADDING));
  const y = Math.max(0, Math.round(minY - GROUP_HEADER_HEIGHT));
  const width = Math.min(MAX_GROUP_WIDTH, Math.max(MIN_GROUP_WIDTH, Math.round(maxX + GROUP_PADDING - x)));
  const height = Math.min(MAX_GROUP_HEIGHT, Math.max(MIN_GROUP_HEIGHT, Math.round(maxY + GROUP_PADDING - y)));
  return { x, y, width, height };
}

/** Recoloca las notas dentro de sus grupos y limpia `groupId` que ya no existen. */
export function reconcileNotesInGroups<N extends NoteRect>(notes: readonly N[], groups: readonly GroupRect[]): N[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  return notes.map((n) => {
    if (!n.groupId) return n;
    const g = byId.get(n.groupId);
    if (!g) return { ...n, groupId: null };
    const pos = clampNoteToGroup(n, g);
    if (pos.x === n.x && pos.y === n.y) return n;
    return { ...n, x: pos.x, y: pos.y };
  });
}

/** Calcula una posición libre dentro de un grupo para añadir una nota nueva. */
export function nextFreePositionInGroup(group: Rect, existingNotes: readonly Rect[]): { x: number; y: number } {
  let x = group.x + GROUP_PADDING;
  let y = group.y + GROUP_HEADER_HEIGHT;
  const occupied = (px: number, py: number) =>
    existingNotes.some((p) => Math.abs(p.x - px) < 20 && Math.abs(p.y - py) < 20);
  for (let tries = 0; tries < 16 && occupied(x, y); tries++) {
    x += 24;
    y += 24;
    if (y + 120 > group.y + group.height - GROUP_PADDING) {
      y = group.y + GROUP_HEADER_HEIGHT;
      x = group.x + GROUP_PADDING + 24 * (tries + 1);
    }
  }
  return clampNoteToGroup({ x, y, width: MIN_STICKY_WIDTH, height: MIN_STICKY_HEIGHT }, group);
}
