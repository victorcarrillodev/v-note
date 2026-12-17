import { describe, it, expect } from "vitest";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "../../content/db/application/testSupport/nodeSqliteStore";
import { insertStickies, serializeStickies, validateStickies } from "./stickies";

describe("backup/domain/stickies", () => {
  it("omite stickies.json si no hay datos y hace ida y vuelta cuando existen", async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    expect(await serializeStickies(db)).toBeNull();

    await db.transaction(async (tx) => {
      await insertStickies(tx, {
        boards: [{ id: "b1", name: "Post-its", view_mode: "grid", sort_order: 0, created_at: 1, updated_at: 1 }],
        groups: [],
        notes: [{
          id: "n1", board_id: "b1", group_id: null, title: "Hola", body: "Mundo", color: "yellow", tags_json: "[]",
          pinned: 0, archived: 0, trashed_at: null, sort_order: 0, x: 40, y: 40, width: 240, height: 200,
          reminder_at: null, created_at: 1, updated_at: 1,
        }],
      });
    });

    const bytes = await serializeStickies(db);
    expect(bytes).not.toBeNull();
    const parsed = validateStickies(JSON.parse(new TextDecoder().decode(bytes!)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.notes).toHaveLength(1);
  });
});
