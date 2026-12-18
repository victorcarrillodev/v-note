import { newId, systemClock, type Clock } from "@vnote/shared";
import { stickyBoardToMarkdown, stickyNoteToMarkdown } from "../domain/exportMarkdown";
import { clampStickyPosition, clampStickySize, nextFreeCanvasPosition } from "../domain/layout";
import { extractInlineTags, extractPageLinks, toggleChecklistLine } from "../domain/markdown";
import {
  boardViewModeOf,
  DEFAULT_GROUP_SIZE,
  DEFAULT_STICKY_SIZE,
  normalizeTags,
  stickyColorOf,
  type BoardViewMode,
  type StickyBoard,
  type StickyColor,
  type StickyGroup,
  type StickyNote,
} from "../domain/types";
import type { StickyRepo } from "../ports/stickyRepo";

export type CreateStickyInput = {
  title?: string;
  body?: string;
  color?: StickyColor;
  tags?: readonly string[];
  groupId?: string | null;
  reminderAt?: string | null;
  x?: number;
  y?: number;
};

export type UpdateStickyPatch = Partial<
  Pick<
    StickyNote,
    "boardId" | "groupId" | "title" | "body" | "color" | "tags" | "pinned" | "archived" | "x" | "y" | "width" | "height" | "reminderAt" | "sortOrder"
  >
>;

/** Casos de uso del módulo de Post-its (tableros, notas, grupos, búsqueda y exportación). */
export class StickyService {
  constructor(
    private readonly repo: StickyRepo,
    private readonly clock: Clock = systemClock,
    private readonly makeId: () => string = newId,
  ) {}

  async listBoards(): Promise<StickyBoard[]> {
    return this.repo.listBoards();
  }

  async ensureDefaultBoard(defaultName = "Sticky notes"): Promise<StickyBoard> {
    const boards = await this.repo.listBoards();
    if (boards.length > 0) return boards[0]!;
    return this.createBoard(defaultName, "grid");
  }

  async createBoard(name: string, viewMode: BoardViewMode = "grid"): Promise<StickyBoard> {
    const boards = await this.repo.listBoards();
    const now = this.clock.now();
    const board: StickyBoard = {
      id: this.makeId(),
      name: name.trim() || "Sticky notes",
      viewMode: boardViewModeOf(viewMode),
      sortOrder: boards.length,
      createdAt: now,
      updatedAt: now,
    };
    await this.repo.saveBoard(board);
    return board;
  }

  async renameBoard(id: string, name: string): Promise<StickyBoard | null> {
    const boards = await this.repo.listBoards();
    const found = boards.find((b) => b.id === id);
    if (!found) return null;
    const next: StickyBoard = { ...found, name: name.trim() || found.name, updatedAt: this.clock.now() };
    await this.repo.saveBoard(next);
    return next;
  }

  async setBoardViewMode(id: string, viewMode: BoardViewMode): Promise<StickyBoard | null> {
    const boards = await this.repo.listBoards();
    const found = boards.find((b) => b.id === id);
    if (!found) return null;
    const next: StickyBoard = { ...found, viewMode: boardViewModeOf(viewMode), updatedAt: this.clock.now() };
    await this.repo.saveBoard(next);
    return next;
  }

  async deleteBoard(id: string): Promise<void> {
    await this.repo.deleteBoard(id);
  }

  async listGroups(boardId: string): Promise<StickyGroup[]> {
    return this.repo.listGroups(boardId);
  }

  async createGroup(boardId: string, title: string, color: StickyColor = "gray"): Promise<StickyGroup> {
    const existing = await this.repo.listGroups(boardId);
    const pos = nextFreeCanvasPosition(existing);
    const group: StickyGroup = {
      id: this.makeId(),
      boardId,
      title: title.trim(),
      color: stickyColorOf(color),
      x: pos.x,
      y: pos.y,
      width: DEFAULT_GROUP_SIZE.width,
      height: DEFAULT_GROUP_SIZE.height,
    };
    await this.repo.saveGroup(group);
    return group;
  }

  async updateGroup(boardId: string, groupId: string, patch: Partial<Omit<StickyGroup, "id" | "boardId">>): Promise<StickyGroup | null> {
    const groups = await this.repo.listGroups(boardId);
    const found = groups.find((g) => g.id === groupId);
    if (!found) return null;
    const pos = clampStickyPosition(patch.x ?? found.x, patch.y ?? found.y);
    const size = clampStickySize(patch.width ?? found.width, patch.height ?? found.height);
    const next: StickyGroup = {
      ...found,
      title: patch.title !== undefined ? patch.title : found.title,
      color: patch.color !== undefined ? stickyColorOf(patch.color) : found.color,
      x: pos.x,
      y: pos.y,
      width: size.width,
      height: size.height,
    };
    await this.repo.saveGroup(next);
    return next;
  }

  async deleteGroup(id: string): Promise<void> {
    await this.repo.deleteGroup(id);
  }

  async listNotes(boardId: string): Promise<StickyNote[]> {
    return this.repo.listNotes(boardId);
  }

  async listAllActiveNotes(): Promise<StickyNote[]> {
    return this.repo.listAllActiveNotes();
  }

  async createNote(boardId: string, input: CreateStickyInput = {}): Promise<StickyNote> {
    const existing = await this.repo.listNotes(boardId);
    const active = existing.filter((n) => n.trashedAt === null);
    const pos =
      input.x !== undefined && input.y !== undefined
        ? clampStickyPosition(input.x, input.y)
        : nextFreeCanvasPosition(active);
    const now = this.clock.now();
    const body = input.body ?? "";
    const tags = normalizeTags([...(input.tags ?? []), ...extractInlineTags(body)]);
    const note: StickyNote = {
      id: this.makeId(),
      boardId,
      groupId: input.groupId ?? null,
      title: input.title ?? "",
      body,
      color: stickyColorOf(input.color),
      tags,
      pinned: false,
      archived: false,
      trashedAt: null,
      sortOrder: active.length,
      x: pos.x,
      y: pos.y,
      width: DEFAULT_STICKY_SIZE.width,
      height: DEFAULT_STICKY_SIZE.height,
      reminderAt: input.reminderAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    await this.repo.saveNote(note);
    return note;
  }

  async updateNote(id: string, patch: UpdateStickyPatch): Promise<StickyNote | null> {
    const found = await this.repo.getNote(id);
    if (!found) return null;
    const body = patch.body !== undefined ? patch.body : found.body;
    const inlineTags = extractInlineTags(body);
    const tags = patch.tags !== undefined ? normalizeTags([...patch.tags, ...inlineTags]) : normalizeTags([...found.tags, ...inlineTags]);
    const pos = clampStickyPosition(patch.x ?? found.x, patch.y ?? found.y);
    const size = clampStickySize(patch.width ?? found.width, patch.height ?? found.height);
    const next: StickyNote = {
      ...found,
      ...patch,
      color: patch.color !== undefined ? stickyColorOf(patch.color) : found.color,
      body,
      tags,
      x: pos.x,
      y: pos.y,
      width: size.width,
      height: size.height,
      updatedAt: this.clock.now(),
    };
    await this.repo.saveNote(next);
    return next;
  }

  async toggleChecklist(id: string, lineIndex: number): Promise<StickyNote | null> {
    const found = await this.repo.getNote(id);
    if (!found) return null;
    const body = toggleChecklistLine(found.body, lineIndex);
    if (body === found.body) return found;
    return this.updateNote(id, { body });
  }

  async setPinned(id: string, pinned: boolean): Promise<StickyNote | null> {
    return this.updateNote(id, { pinned });
  }

  async setArchived(id: string, archived: boolean): Promise<StickyNote | null> {
    return this.updateNote(id, { archived, ...(archived ? { pinned: false } : {}) });
  }

  async trashNote(id: string): Promise<StickyNote | null> {
    const found = await this.repo.getNote(id);
    if (!found) return null;
    const next: StickyNote = { ...found, trashedAt: this.clock.now(), pinned: false, updatedAt: this.clock.now() };
    await this.repo.saveNote(next);
    return next;
  }

  async restoreNote(id: string): Promise<StickyNote | null> {
    const found = await this.repo.getNote(id);
    if (!found) return null;
    const next: StickyNote = { ...found, trashedAt: null, updatedAt: this.clock.now() };
    await this.repo.saveNote(next);
    return next;
  }

  async deleteNotePermanently(id: string): Promise<void> {
    await this.repo.deleteNotePermanently(id);
  }

  async emptyTrash(boardId: string): Promise<void> {
    await this.repo.emptyTrash(boardId);
  }

  async duplicateNote(id: string): Promise<StickyNote | null> {
    const found = await this.repo.getNote(id);
    if (!found) return null;
    return this.createNote(found.boardId, {
      title: found.title,
      body: found.body,
      color: found.color,
      tags: found.tags,
      groupId: found.groupId,
      reminderAt: found.reminderAt,
    });
  }

  async reorderNotes(boardId: string, orderedIds: readonly string[]): Promise<void> {
    const notes = await this.repo.listNotes(boardId);
    const byId = new Map(notes.map((n) => [n.id, n]));
    const now = this.clock.now();
    for (let i = 0; i < orderedIds.length; i++) {
      const n = byId.get(orderedIds[i]!);
      if (n && n.sortOrder !== i) {
        await this.repo.saveNote({ ...n, sortOrder: i, updatedAt: now });
      }
    }
  }

  async search(query: string): Promise<StickyNote[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const all = await this.repo.listAllActiveNotes();
    return all.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }

  async exportNoteMarkdown(id: string): Promise<string | null> {
    const found = await this.repo.getNote(id);
    return found ? stickyNoteToMarkdown(found) : null;
  }

  async exportBoardMarkdown(boardId: string): Promise<string | null> {
    const boards = await this.repo.listBoards();
    const board = boards.find((b) => b.id === boardId);
    if (!board) return null;
    const notes = await this.repo.listNotes(boardId);
    return stickyBoardToMarkdown(board, notes);
  }

  async listByTag(tag: string): Promise<StickyNote[]> {
    const target = tag.trim().replace(/^#+/, "").toLowerCase();
    if (!target) return [];
    const all = await this.repo.listAllActiveNotes();
    return all.filter((n) => n.tags.some((t) => t.toLowerCase() === target));
  }

  async listWithReminders(): Promise<StickyNote[]> {
    const all = await this.repo.listAllActiveNotes();
    return all
      .filter((n) => Boolean(n.reminderAt))
      .sort((a, b) => (a.reminderAt ?? "").localeCompare(b.reminderAt ?? ""));
  }

  async listLinkedToPage(pageTitle: string): Promise<StickyNote[]> {
    const target = pageTitle.trim().toLowerCase();
    if (!target) return [];
    const all = await this.repo.listAllActiveNotes();
    return all.filter((n) => extractPageLinks(n.body).some((l) => l.toLowerCase() === target));
  }

  async listLinkedNotes(): Promise<{ note: StickyNote; pageTitles: string[] }[]> {
    const all = await this.repo.listAllActiveNotes();
    const out: { note: StickyNote; pageTitles: string[] }[] = [];
    for (const note of all) {
      const pageTitles = extractPageLinks(note.body);
      if (pageTitles.length > 0) out.push({ note, pageTitles });
    }
    return out;
  }

  async convertToPage(id: string, createPage: (title: string, markdown: string) => Promise<string>): Promise<string | null> {
    const found = await this.repo.getNote(id);
    if (!found) return null;
    const title = found.title.trim() || found.body.split("\n")[0]?.trim() || "Sticky note";
    return createPage(title, found.body);
  }
}
