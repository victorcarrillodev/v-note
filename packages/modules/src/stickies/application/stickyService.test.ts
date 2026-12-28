import { describe, it, expect, vi } from "vitest";
import { FakeClock } from "@vnote/shared";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "../../content/db/application/testSupport/nodeSqliteStore";
import { SqliteStickyRepo } from "./sqliteStickyRepo";
import { StickyService } from "./stickyService";

describe("StickyService", () => {
  const setup = async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    const clock = new FakeClock(1000);
    let seq = 0;
    const service = new StickyService(new SqliteStickyRepo(db), clock, () => `id-${++seq}`);
    return { service, clock };
  };

  it("crea tablero por defecto y notas con etiquetas inline", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard("Post-its");
    expect(board.name).toBe("Post-its");

    const n = await service.createNote(board.id, { title: "Idea", body: "- [ ] Probar #vnote", color: "blue" });
    expect(n.tags).toEqual(["vnote"]);
    expect(n.color).toBe("#5f8efc");

    const toggled = await service.toggleChecklist(n.id, 0);
    expect(toggled?.body).toBe("- [x] Probar #vnote");
  });

  it("fija, archiva, mueve a papelera, restaura y busca", async () => {
    const { service, clock } = await setup();
    const board = await service.ensureDefaultBoard();
    const n1 = await service.createNote(board.id, { title: "Examen", body: "Repasar redes" });
    await service.setPinned(n1.id, true);
    expect((await service.listNotes(board.id))[0]?.pinned).toBe(true);

    await service.setArchived(n1.id, true);
    expect((await service.listNotes(board.id))[0]?.archived).toBe(true);
    expect((await service.listNotes(board.id))[0]?.pinned).toBe(false);

    expect((await service.search("redes")).map((n) => n.id)).toEqual([n1.id]);

    clock.advance(500);
    await service.trashNote(n1.id);
    expect(await service.search("redes")).toEqual([]);

    await service.restoreNote(n1.id);
    expect((await service.search("redes")).map((n) => n.id)).toEqual([n1.id]);
  });

  it("duplica, exporta a Markdown y convierte a página", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard("Trabajo");
    const n = await service.createNote(board.id, { title: "Nota 1", body: "Contenido" });

    const dup = await service.duplicateNote(n.id);
    expect(dup?.id).not.toBe(n.id);
    expect(dup?.title).toBe("Nota 1");

    const md = await service.exportBoardMarkdown(board.id);
    expect(md).toContain("# Trabajo");
    expect(md).toContain("## Nota 1");

    const createPage = vi.fn().mockResolvedValue("page-99");
    const pageId = await service.convertToPage(n.id, createPage);
    expect(pageId).toBe("page-99");
    expect(createPage).toHaveBeenCalledWith("Nota 1", "Contenido");
  });

  it("asigna, cambia y quita groupId al mover notas (RF-72, RF-75)", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const g1 = await service.createGroup(board.id, "Grupo 1");
    const g2 = await service.createGroup(board.id, "Grupo 2");
    const n = await service.createNote(board.id, { title: "Nota", x: 10, y: 10 });

    const movedToG1 = await service.moveNoteToPosition(n.id, g1.x + 12, g1.y + 12, g1.id);
    expect(movedToG1?.groupId).toBe(g1.id);

    const assignedToG2 = await service.assignNoteToGroup(n.id, g2.id);
    expect(assignedToG2?.groupId).toBe(g2.id);

    const removed = await service.moveNoteToPosition(n.id, 600, 600, null);
    expect(removed?.groupId).toBeNull();
  });

  it("mueve un grupo junto con sus notas conservando el offset relativo (RF-73)", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const g = await service.createGroup(board.id, "Grupo");
    const n = await service.createNote(board.id, {
      title: "Miembro",
      groupId: g.id,
      x: g.x + 24,
      y: g.y + 36,
    });

    await service.moveGroup(board.id, g.id, g.x + 100, g.y + 50);

    const [updatedGroup] = await service.listGroups(board.id);
    const [updatedNote] = await service.listNotes(board.id);
    expect(updatedGroup?.x).toBe(g.x + 100);
    expect(updatedGroup?.y).toBe(g.y + 50);
    expect(updatedNote?.x).toBe(n.x + 100);
    expect(updatedNote?.y).toBe(n.y + 50);
  });

  it("libera las notas en su posición actual al borrar un grupo (RF-79)", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const g = await service.createGroup(board.id, "Temporal");
    const n = await service.createNote(board.id, {
      title: "Libre",
      groupId: g.id,
      x: g.x + 20,
      y: g.y + 20,
    });

    await service.deleteGroup(g.id);

    expect(await service.listGroups(board.id)).toEqual([]);
    const [after] = await service.listNotes(board.id);
    expect(after?.groupId).toBeNull();
    expect(after?.x).toBe(n.x);
    expect(after?.y).toBe(n.y);
  });

  it("persiste el estado colapsado de un grupo (RF-77)", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const g = await service.createGroup(board.id, "Colapsable");

    await service.setGroupCollapsed(board.id, g.id, true);
    const [loaded] = await service.listGroups(board.id);
    expect(loaded?.collapsed).toBe(true);
  });

  it("agrupa una selección de notas creando un grupo que las envuelve (RF-80)", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const n1 = await service.createNote(board.id, { title: "N1", x: 100, y: 100 });
    const n2 = await service.createNote(board.id, { title: "N2", x: 400, y: 300 });

    const group = await service.groupNotes(board.id, [n1.id, n2.id], "Selección");
    expect(group).not.toBeNull();
    expect(group!.x).toBeLessThanOrEqual(n1.x);
    expect(group!.y).toBeLessThanOrEqual(n1.y);
    expect(group!.x + group!.width).toBeGreaterThanOrEqual(n2.x + n2.width);
    expect(group!.y + group!.height).toBeGreaterThanOrEqual(n2.y + n2.height);

    const notes = await service.listNotes(board.id);
    expect(notes.every((n) => n.groupId === group!.id)).toBe(true);
  });

  it("createGroup evita colocar el primer grupo encima de una nota existente en (40, 40)", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const n1 = await service.createNote(board.id, { title: "Primera nota" });
    expect({ x: n1.x, y: n1.y }).toEqual({ x: 40, y: 40 });

    const g1 = await service.createGroup(board.id, "Primer grupo");
    expect(g1.x !== n1.x || g1.y !== n1.y).toBe(true);
  });

  it("expande el grupo al redimensionar una nota miembro y al reconciliar notas desbordadas", async () => {
    const { service } = await setup();
    const board = await service.ensureDefaultBoard();
    const g = await service.createGroup(board.id, "Contenedor");
    const n = await service.createNote(board.id, {
      title: "Grande",
      groupId: g.id,
      x: g.x + 16,
      y: g.y + 44,
    });

    // Redimensionar una nota miembro agranda el grupo para contenerla
    await service.updateNote(n.id, { width: 520, height: 420 });
    const [afterResize] = await service.listGroups(board.id);
    expect(afterResize!.x + afterResize!.width).toBeGreaterThanOrEqual(n.x + 520 + 16);
    expect(afterResize!.y + afterResize!.height).toBeGreaterThanOrEqual(n.y + 420 + 16);

    // Si el grupo se encoge manualmente por debajo de la nota, reconcileBoardGroups vuelve a expandirlo
    await service.resizeGroup(board.id, g.id, 260, 180);
    await service.reconcileBoardGroups(board.id);
    const [afterReconcile] = await service.listGroups(board.id);
    const [noteAfter] = await service.listNotes(board.id);
    expect(afterReconcile!.x + afterReconcile!.width).toBeGreaterThanOrEqual(noteAfter!.x + noteAfter!.width + 16);
    expect(afterReconcile!.y + afterReconcile!.height).toBeGreaterThanOrEqual(noteAfter!.y + noteAfter!.height + 16);
  });
});
