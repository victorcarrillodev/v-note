import { describe, it, expect } from "vitest";
import { stickyBoardToMarkdown, stickyNoteToMarkdown } from "./exportMarkdown";
import type { StickyBoard, StickyNote } from "./types";

const baseNote = (over: Partial<StickyNote> = {}): StickyNote => ({
  id: "n1",
  boardId: "b1",
  groupId: null,
  title: "",
  body: "",
  color: "#fcf75f",
  colorStyle: "fill",
  tags: [],
  pinned: false,
  archived: false,
  trashedAt: null,
  sortOrder: 0,
  x: 40,
  y: 40,
  width: 240,
  height: 200,
  reminderAt: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

const board: StickyBoard = {
  id: "b1",
  name: "Estudio",
  viewMode: "grid",
  sortOrder: 0,
  createdAt: 1,
  updatedAt: 1,
};

describe("stickies/domain/exportMarkdown", () => {
  it("exporta una nota con título, cuerpo, etiquetas y recordatorio", () => {
    const md = stickyNoteToMarkdown(baseNote({ title: "Repaso", body: "- [ ] Leer cap 3", tags: ["SO"], reminderAt: "2026-12-20T09:00" }));
    expect(md).toBe("## Repaso\n\n- [ ] Leer cap 3\n\n> #SO · ⏰ 2026-12-20T09:00");
  });

  it("exporta un tablero poniendo primero las fijadas y omitiendo archivo y papelera", () => {
    const notes = [
      baseNote({ id: "a", title: "Normal", body: "Uno", sortOrder: 1 }),
      baseNote({ id: "b", title: "Fijada", body: "Dos", pinned: true, sortOrder: 5 }),
      baseNote({ id: "c", title: "Archivada", body: "Tres", archived: true }),
      baseNote({ id: "d", title: "Borrada", body: "Cuatro", trashedAt: 100 }),
    ];
    const md = stickyBoardToMarkdown(board, notes);
    expect(md).toBe("# Estudio\n\n## Fijada\n\nDos\n\n---\n\n## Normal\n\nUno\n");
  });
});
