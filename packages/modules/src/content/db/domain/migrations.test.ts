// T-043 (prueba primero): migración 001 crea meta y pages.
import { describe, it, expect } from "vitest";
import { createNodeSqliteStore } from "../application/testSupport/nodeSqliteStore";
import { migrate } from "./migrate";
import { migrations } from "./migrations";

describe("migración 001", () => {
  it("crea las tablas meta y pages con las columnas del plan", async () => {
    const db = await createNodeSqliteStore(":memory:");
    expect((await migrate(db, migrations.slice(0, 1))).ok).toBe(true); // solo la migración 001 (las posteriores tienen sus propias pruebas)
    const cols = async (t: string) => (await db.query<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);
    expect(await cols("meta")).toEqual(["key", "value"]);
    expect(await cols("pages")).toEqual([
      "id", "parent_id", "position", "title", "icon", "cover", "kind", "favorite", "created_at", "updated_at", "deleted_at", "deleted_root_id",
    ]);
  });
  it("rechaza tipos de página desconocidos y padres inexistentes", async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    await expect(db.exec("INSERT INTO pages(id, position, kind, created_at, updated_at) VALUES ('a','a0','raro',0,0)")).rejects.toThrow();
    await expect(db.exec("INSERT INTO pages(id, parent_id, position, created_at, updated_at) VALUES ('a','zzz','a0',0,0)")).rejects.toThrow();
  });
});

describe("migración 016 (post-its)", () => {
  it("crea sticky_boards, sticky_groups y sticky_notes con sus restricciones", async () => {
    const db = await createNodeSqliteStore(":memory:");
    const res = await migrate(db, migrations);
    expect(res.ok).toBe(true);
    const cols = async (t: string) => (await db.query<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);
    expect(await cols("sticky_boards")).toEqual(["id", "name", "view_mode", "sort_order", "created_at", "updated_at"]);
    expect(await cols("sticky_groups")).toEqual(["id", "board_id", "title", "color", "x", "y", "width", "height", "collapsed"]);
    expect(await cols("sticky_notes")).toContain("reminder_at");
    await expect(db.exec("INSERT INTO sticky_boards(id, name, view_mode, created_at, updated_at) VALUES ('b1','Tablero','invalido',0,0)")).rejects.toThrow();
    await expect(db.exec("INSERT INTO sticky_notes(id, board_id, created_at, updated_at) VALUES ('n1','no-existe',0,0)")).rejects.toThrow();
  });
});

describe("migración 018 (sticky groups colapsados y colores vivos con estilo)", () => {
  it("migra datos v17 con colores legados y agrega collapsed y color_style", async () => {
    const db = await createNodeSqliteStore(":memory:");
    expect((await migrate(db, migrations.slice(0, 17))).ok).toBe(true);

    await db.exec("INSERT INTO sticky_boards(id, name, view_mode, created_at, updated_at) VALUES ('b1','Tablero','canvas',1,1)");
    await db.exec("INSERT INTO sticky_groups(id, board_id, title, color) VALUES ('g1','b1','Grupo','blue')");
    await db.exec("INSERT INTO sticky_notes(id, board_id, group_id, title, body, color, created_at, updated_at) VALUES ('n1','b1','g1','A','B','yellow',1,1)");
    await db.exec("INSERT INTO sticky_notes(id, board_id, group_id, title, body, color, created_at, updated_at) VALUES ('n2','b1',NULL,'C','D','pink',1,1)");

    expect((await migrate(db, migrations)).ok).toBe(true);

    const groups = await db.query<{ id: string; color: string; collapsed: number }>("SELECT id, color, collapsed FROM sticky_groups");
    expect(groups).toEqual([{ id: "g1", color: "#5f8efc", collapsed: 0 }]);

    const notes = await db.query<{ id: string; color: string; color_style: string }>("SELECT id, color, color_style FROM sticky_notes ORDER BY id");
    expect(notes).toEqual([
      { id: "n1", color: "#fcf75f", color_style: "fill" },
      { id: "n2", color: "#fc5fd2", color_style: "fill" },
    ]);

    await expect(
      db.exec("INSERT INTO sticky_notes(id, board_id, color_style, created_at, updated_at) VALUES ('n3','b1','invalido',1,1)"),
    ).rejects.toThrow();
  });
});

describe("migración 019 (origen de instantáneas de página)", () => {
  it("añade source_device_name y source_kind manteniendo NULL en instantáneas previas", async () => {
    const db = await createNodeSqliteStore(":memory:");
    expect((await migrate(db, migrations.slice(0, 18))).ok).toBe(true);

    await db.exec("INSERT INTO pages(id, position, created_at, updated_at) VALUES ('p1','a0',1,1)");
    await db.exec("INSERT INTO page_snapshots(id, page_id, created_at, content) VALUES ('s1','p1',100,x'0102')");

    expect((await migrate(db, migrations)).ok).toBe(true);

    const cols = (await db.query<{ name: string }>("PRAGMA table_info(page_snapshots)")).map((c) => c.name);
    expect(cols).toEqual(["id", "page_id", "created_at", "content", "source_device_name", "source_kind"]);

    const prev = await db.query<{ id: string; source_device_name: string | null; source_kind: string | null }>(
      "SELECT id, source_device_name, source_kind FROM page_snapshots WHERE id = 's1'",
    );
    expect(prev).toEqual([{ id: "s1", source_device_name: null, source_kind: null }]);

    await db.exec(
      "INSERT INTO page_snapshots(id, page_id, created_at, content, source_device_name, source_kind) VALUES ('s2','p1',200,x'03','Laptop Linux','sync_merge')",
    );
    const created = await db.query<{ id: string; source_device_name: string | null; source_kind: string | null }>(
      "SELECT id, source_device_name, source_kind FROM page_snapshots WHERE id = 's2'",
    );
    expect(created).toEqual([{ id: "s2", source_device_name: "Laptop Linux", source_kind: "sync_merge" }]);
  });
});
