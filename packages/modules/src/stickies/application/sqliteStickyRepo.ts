import type { SqlStore } from "@vnote/modules/content";
import { boardViewModeOf, normalizeTags, stickyColorOf, stickyColorStyleOf, type StickyBoard, type StickyGroup, type StickyNote } from "../domain/types";
import type { StickyRepo } from "../ports/stickyRepo";

type BoardRow = { id: string; name: string; view_mode: string; sort_order: number; created_at: number; updated_at: number };
type GroupRow = { id: string; board_id: string; title: string; color: string; x: number; y: number; width: number; height: number; collapsed: number };
type NoteRow = {
  id: string; board_id: string; group_id: string | null; title: string; body: string; color: string; color_style: string; tags_json: string;
  pinned: number; archived: number; trashed_at: number | null; sort_order: number; x: number; y: number; width: number; height: number;
  reminder_at: string | null; created_at: number; updated_at: number;
};

const toBoard = (r: BoardRow): StickyBoard => ({
  id: r.id,
  name: r.name,
  viewMode: boardViewModeOf(r.view_mode),
  sortOrder: r.sort_order,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toGroup = (r: GroupRow): StickyGroup => ({
  id: r.id,
  boardId: r.board_id,
  title: r.title,
  color: stickyColorOf(r.color),
  x: r.x,
  y: r.y,
  width: r.width,
  height: r.height,
  collapsed: r.collapsed === 1,
});

const parseTags = (raw: string): string[] => {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeTags(parsed.filter((x): x is string => typeof x === "string")) : [];
  } catch {
    return [];
  }
};

const toNote = (r: NoteRow): StickyNote => ({
  id: r.id,
  boardId: r.board_id,
  groupId: r.group_id,
  title: r.title,
  body: r.body,
  color: stickyColorOf(r.color),
  colorStyle: stickyColorStyleOf(r.color_style),
  tags: parseTags(r.tags_json),
  pinned: r.pinned === 1,
  archived: r.archived === 1,
  trashedAt: r.trashed_at,
  sortOrder: r.sort_order,
  x: r.x,
  y: r.y,
  width: r.width,
  height: r.height,
  reminderAt: r.reminder_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Adaptador SQLite del repositorio de post-its sobre SqlStore. */
export class SqliteStickyRepo implements StickyRepo {
  constructor(private readonly db: SqlStore) {}

  async listBoards(): Promise<StickyBoard[]> {
    const rows = await this.db.query<BoardRow>("SELECT * FROM sticky_boards ORDER BY sort_order ASC, created_at ASC");
    return rows.map(toBoard);
  }

  async saveBoard(b: StickyBoard): Promise<void> {
    await this.db.exec(
      `INSERT INTO sticky_boards(id, name, view_mode, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, view_mode=excluded.view_mode, sort_order=excluded.sort_order, updated_at=excluded.updated_at`,
      [b.id, b.name, b.viewMode, b.sortOrder, b.createdAt, b.updatedAt],
    );
  }

  async deleteBoard(id: string): Promise<void> {
    await this.db.exec("DELETE FROM sticky_boards WHERE id = ?", [id]);
  }

  async listGroups(boardId: string): Promise<StickyGroup[]> {
    const rows = await this.db.query<GroupRow>("SELECT * FROM sticky_groups WHERE board_id = ?", [boardId]);
    return rows.map(toGroup);
  }

  async saveGroup(g: StickyGroup): Promise<void> {
    await this.db.exec(
      `INSERT INTO sticky_groups(id, board_id, title, color, x, y, width, height, collapsed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, color=excluded.color, x=excluded.x, y=excluded.y, width=excluded.width, height=excluded.height, collapsed=excluded.collapsed`,
      [g.id, g.boardId, g.title, g.color, g.x, g.y, g.width, g.height, g.collapsed ? 1 : 0],
    );
  }

  async deleteGroup(id: string): Promise<void> {
    await this.db.exec("UPDATE sticky_notes SET group_id = NULL WHERE group_id = ?", [id]);
    await this.db.exec("DELETE FROM sticky_groups WHERE id = ?", [id]);
  }

  async listNotes(boardId: string): Promise<StickyNote[]> {
    const rows = await this.db.query<NoteRow>(
      "SELECT * FROM sticky_notes WHERE board_id = ? ORDER BY pinned DESC, sort_order ASC, updated_at DESC",
      [boardId],
    );
    return rows.map(toNote);
  }

  async listAllActiveNotes(): Promise<StickyNote[]> {
    const rows = await this.db.query<NoteRow>(
      "SELECT * FROM sticky_notes WHERE trashed_at IS NULL ORDER BY updated_at DESC",
    );
    return rows.map(toNote);
  }

  async getNote(id: string): Promise<StickyNote | null> {
    const rows = await this.db.query<NoteRow>("SELECT * FROM sticky_notes WHERE id = ?", [id]);
    return rows[0] ? toNote(rows[0]) : null;
  }

  async saveNote(n: StickyNote): Promise<void> {
    await this.db.exec(
      `INSERT INTO sticky_notes(id, board_id, group_id, title, body, color, color_style, tags_json, pinned, archived, trashed_at, sort_order, x, y, width, height, reminder_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         board_id=excluded.board_id, group_id=excluded.group_id, title=excluded.title, body=excluded.body,
         color=excluded.color, color_style=excluded.color_style, tags_json=excluded.tags_json, pinned=excluded.pinned, archived=excluded.archived,
         trashed_at=excluded.trashed_at, sort_order=excluded.sort_order, x=excluded.x, y=excluded.y,
         width=excluded.width, height=excluded.height, reminder_at=excluded.reminder_at, updated_at=excluded.updated_at`,
      [
        n.id, n.boardId, n.groupId, n.title, n.body, n.color, stickyColorStyleOf(n.colorStyle), JSON.stringify(n.tags),
        n.pinned ? 1 : 0, n.archived ? 1 : 0, n.trashedAt, n.sortOrder,
        n.x, n.y, n.width, n.height, n.reminderAt, n.createdAt, n.updatedAt,
      ],
    );
  }

  async deleteNotePermanently(id: string): Promise<void> {
    await this.db.exec("DELETE FROM sticky_notes WHERE id = ?", [id]);
  }

  async emptyTrash(boardId: string): Promise<void> {
    await this.db.exec("DELETE FROM sticky_notes WHERE board_id = ? AND trashed_at IS NOT NULL", [boardId]);
  }
}
