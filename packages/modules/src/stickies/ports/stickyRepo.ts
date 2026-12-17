import type { StickyBoard, StickyGroup, StickyNote } from "../domain/types";

/** Puerto de persistencia para tableros, grupos visuales y post-its del espacio de trabajo. */
export interface StickyRepo {
  listBoards(): Promise<StickyBoard[]>;
  saveBoard(board: StickyBoard): Promise<void>;
  deleteBoard(id: string): Promise<void>;

  listGroups(boardId: string): Promise<StickyGroup[]>;
  saveGroup(group: StickyGroup): Promise<void>;
  deleteGroup(id: string): Promise<void>;

  listNotes(boardId: string): Promise<StickyNote[]>;
  listAllActiveNotes(): Promise<StickyNote[]>;
  getNote(id: string): Promise<StickyNote | null>;
  saveNote(note: StickyNote): Promise<void>;
  deleteNotePermanently(id: string): Promise<void>;
  emptyTrash(boardId: string): Promise<void>;
}
