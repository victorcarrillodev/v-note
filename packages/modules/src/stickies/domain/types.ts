export const STICKY_COLORS = ["yellow", "blue", "green", "pink", "purple", "orange", "gray"] as const;
export type StickyColor = (typeof STICKY_COLORS)[number];

export const BOARD_VIEW_MODES = ["grid", "canvas"] as const;
export type BoardViewMode = (typeof BOARD_VIEW_MODES)[number];

export const DEFAULT_STICKY_SIZE = { width: 240, height: 200 } as const;
export const DEFAULT_GROUP_SIZE = { width: 320, height: 240 } as const;

export interface StickyBoard {
  id: string;
  name: string;
  viewMode: BoardViewMode;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface StickyGroup {
  id: string;
  boardId: string;
  title: string;
  color: StickyColor;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StickyNote {
  id: string;
  boardId: string;
  groupId: string | null;
  title: string;
  body: string;
  color: StickyColor;
  tags: readonly string[];
  pinned: boolean;
  archived: boolean;
  trashedAt: number | null;
  sortOrder: number;
  x: number;
  y: number;
  width: number;
  height: number;
  reminderAt: string | null;
  createdAt: number;
  updatedAt: number;
}

/** Normaliza un color de post-it; si no es válido, devuelve amarillo. */
export function stickyColorOf(raw?: string | null): StickyColor {
  return (STICKY_COLORS as readonly string[]).includes(raw ?? "") ? (raw as StickyColor) : "yellow";
}

/** Normaliza el modo de vista de un tablero; por defecto cuadrícula. */
export function boardViewModeOf(raw?: string | null): BoardViewMode {
  return (BOARD_VIEW_MODES as readonly string[]).includes(raw ?? "") ? (raw as BoardViewMode) : "grid";
}

/** Limpia etiquetas: quita `#` inicial, espacios, vacíos y duplicados sin distinguir mayúsculas. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = raw.trim().replace(/^#+/, "");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}
