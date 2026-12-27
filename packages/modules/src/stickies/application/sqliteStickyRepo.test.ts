import { describe, it, expect } from "vitest";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "../../content/db/application/testSupport/nodeSqliteStore";
import { SqliteStickyRepo } from "./sqliteStickyRepo";
import type { StickyBoard, StickyGroup, StickyNote } from "../domain/types";

describe("SqliteStickyRepo", () => {
  const setup = async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    return new SqliteStickyRepo(db);
  };

  const board: StickyBoard = { id: "b1", name: "General", viewMode: "grid", sortOrder: 0, createdAt: 10, updatedAt: 10 };
  const group: StickyGroup = { id: "g1", boardId: "b1", title: "Ideas", color: "#5f8efc", x: 0, y: 0, width: 320, height: 240, collapsed: false };
  const note = (over: Partial<StickyNote> = {}): StickyNote => ({
    id: "n1", boardId: "b1", groupId: null, title: "Nota", body: "Cuerpo", color: "#fcf75f", colorStyle: "fill",
    tags: ["tag1"], pinned: false, archived: false, trashedAt: null, sortOrder: 0,
    x: 40, y: 40, width: 240, height: 200, reminderAt: null, createdAt: 10, updatedAt: 10,
    ...over,
  });

  it("guarda, actualiza y lista tableros, grupos y post-its", async () => {
    const repo = await setup();
    await repo.saveBoard(board);
    await repo.saveGroup({ ...group, collapsed: true });
    await repo.saveNote(note({ groupId: "g1", colorStyle: "panel" }));

    expect(await repo.listBoards()).toHaveLength(1);
    const groups = await repo.listGroups("b1");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.collapsed).toBe(true);
    const saved = await repo.getNote("n1");
    expect(saved?.tags).toEqual(["tag1"]);
    expect(saved?.groupId).toBe("g1");
    expect(saved?.colorStyle).toBe("panel");

    await repo.deleteGroup("g1");
    expect((await repo.getNote("n1"))?.groupId).toBeNull();
  });

  it("vacía solo la papelera y filtra listAllActiveNotes", async () => {
    const repo = await setup();
    await repo.saveBoard(board);
    await repo.saveNote(note({ id: "act" }));
    await repo.saveNote(note({ id: "tr", trashedAt: 99 }));

    expect((await repo.listAllActiveNotes()).map((n) => n.id)).toEqual(["act"]);
    await repo.emptyTrash("b1");
    expect((await repo.listNotes("b1")).map((n) => n.id)).toEqual(["act"]);
  });
});
