import { parseCustomAccent, type CustomAccent } from "@vnote/shared/design";

export const LEGACY_STICKY_COLORS: Record<string, CustomAccent> = {
  yellow: "#fcf75f",
  blue: "#5f8efc",
  green: "#5ffc93",
  pink: "#fc5fd2",
  purple: "#a35ffc",
  orange: "#fc995f",
  gray: "#6b6a66",
};
export const DEFAULT_STICKY_COLOR: CustomAccent = "#6b6a66";
export const DEFAULT_NEW_NOTE_COLOR: CustomAccent = LEGACY_STICKY_COLORS.yellow!;

export type StickyColor = CustomAccent;

export const STICKY_COLOR_STYLES = ["fill", "panel"] as const;
export type StickyColorStyle = (typeof STICKY_COLOR_STYLES)[number];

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
  collapsed: boolean;
}

export interface StickyNote {
  id: string;
  boardId: string;
  groupId: string | null;
  title: string;
  body: string;
  color: StickyColor;
  colorStyle: StickyColorStyle;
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

/** Normaliza un color de post-it o grupo; acepta hex/degradado, nombres legados o cae al gris predeterminado. */
export function stickyColorOf(raw?: string | null): StickyColor {
  return parseCustomAccent(raw) ?? (raw ? LEGACY_STICKY_COLORS[raw.toLowerCase()] : undefined) ?? DEFAULT_STICKY_COLOR;
}

/** Normaliza el estilo visual de una nota; por defecto "fill". */
export function stickyColorStyleOf(raw?: string | null): StickyColorStyle {
  return raw === "panel" ? "panel" : "fill";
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
