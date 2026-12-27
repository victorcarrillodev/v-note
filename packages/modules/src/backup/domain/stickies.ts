import { appError, err, ok, stableJson, type Result } from "@vnote/shared";
import type { SqlExecutor, SqlStore } from "@vnote/modules/content";

export type StickyBoardBackup = { id: string; name: string; view_mode: string; sort_order: number; created_at: number; updated_at: number };
export type StickyGroupBackup = { id: string; board_id: string; title: string; color: string; x: number; y: number; width: number; height: number; collapsed?: number };
export type StickyNoteBackup = {
  id: string; board_id: string; group_id: string | null; title: string; body: string; color: string; color_style?: string; tags_json: string;
  pinned: number; archived: number; trashed_at: number | null; sort_order: number; x: number; y: number; width: number; height: number;
  reminder_at: string | null; created_at: number; updated_at: number;
};

export type StickiesBackup = { boards: StickyBoardBackup[]; groups: StickyGroupBackup[]; notes: StickyNoteBackup[] };

const invalid = (message: string) => err(appError("INVALID", message));

/** `stickies.json`: tableros, grupos y post-its del espacio en orden estable. Solo existe si hay datos. */
export async function serializeStickies(store: SqlStore): Promise<Uint8Array | null> {
  const boards = await store.query<StickyBoardBackup>("SELECT * FROM sticky_boards ORDER BY sort_order, id");
  const groups = await store.query<StickyGroupBackup>("SELECT * FROM sticky_groups ORDER BY board_id, id");
  const notes = await store.query<StickyNoteBackup>("SELECT * FROM sticky_notes ORDER BY board_id, id");
  if (boards.length === 0 && groups.length === 0 && notes.length === 0) return null;
  return new TextEncoder().encode(stableJson({ boards, groups, notes }));
}

export function validateStickies(raw: unknown): Result<StickiesBackup> {
  if (raw === undefined) return ok({ boards: [], groups: [], notes: [] });
  const r = raw as { boards?: unknown; groups?: unknown; notes?: unknown } | null;
  if (!r || !Array.isArray(r.boards) || !Array.isArray(r.groups) || !Array.isArray(r.notes)) {
    return invalid("stickies.json está incompleto");
  }
  const boardIds = new Set<string>();
  for (const b of r.boards as StickyBoardBackup[]) {
    if (!b || typeof b.id !== "string" || typeof b.name !== "string" || (b.view_mode !== "grid" && b.view_mode !== "canvas") || boardIds.has(b.id)) {
      return invalid("stickies.json tiene un tablero inválido");
    }
    boardIds.add(b.id);
  }
  const groupIds = new Set<string>();
  for (const g of r.groups as StickyGroupBackup[]) {
    if (!g || typeof g.id !== "string" || !boardIds.has(g.board_id) || groupIds.has(g.id)) {
      return invalid("stickies.json tiene un grupo inválido");
    }
    groupIds.add(g.id);
  }
  const noteIds = new Set<string>();
  for (const n of r.notes as StickyNoteBackup[]) {
    if (!n || typeof n.id !== "string" || !boardIds.has(n.board_id) || noteIds.has(n.id)) {
      return invalid("stickies.json tiene un post-it inválido");
    }
    noteIds.add(n.id);
  }
  return ok({ boards: r.boards as StickyBoardBackup[], groups: r.groups as StickyGroupBackup[], notes: r.notes as StickyNoteBackup[] });
}

export async function insertStickies(tx: SqlExecutor, data: StickiesBackup): Promise<void> {
  for (const b of data.boards) {
    await tx.exec(
      "INSERT INTO sticky_boards(id, name, view_mode, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      [b.id, b.name, b.view_mode, b.sort_order, b.created_at, b.updated_at],
    );
  }
  for (const g of data.groups) {
    await tx.exec(
      "INSERT INTO sticky_groups(id, board_id, title, color, x, y, width, height, collapsed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [g.id, g.board_id, g.title, g.color, g.x, g.y, g.width, g.height, g.collapsed ?? 0],
    );
  }
  for (const n of data.notes) {
    await tx.exec(
      `INSERT INTO sticky_notes(id, board_id, group_id, title, body, color, color_style, tags_json, pinned, archived, trashed_at, sort_order, x, y, width, height, reminder_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        n.id, n.board_id, n.group_id, n.title, n.body, n.color, n.color_style === "panel" ? "panel" : "fill", n.tags_json,
        n.pinned, n.archived, n.trashed_at, n.sort_order, n.x, n.y, n.width, n.height, n.reminder_at, n.created_at, n.updated_at,
      ],
    );
  }
}
