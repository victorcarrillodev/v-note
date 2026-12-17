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
    expect(await cols("sticky_groups")).toEqual(["id", "board_id", "title", "color", "x", "y", "width", "height"]);
    expect(await cols("sticky_notes")).toContain("reminder_at");
    await expect(db.exec("INSERT INTO sticky_boards(id, name, view_mode, created_at, updated_at) VALUES ('b1','Tablero','invalido',0,0)")).rejects.toThrow();
    await expect(db.exec("INSERT INTO sticky_notes(id, board_id, created_at, updated_at) VALUES ('n1','no-existe',0,0)")).rejects.toThrow();
  });
});
