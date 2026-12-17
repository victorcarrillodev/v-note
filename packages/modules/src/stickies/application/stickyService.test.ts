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
    expect(n.color).toBe("blue");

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
});
