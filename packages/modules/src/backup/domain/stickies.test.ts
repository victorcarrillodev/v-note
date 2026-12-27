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
        groups: [{ id: "g1", board_id: "b1", title: "Grupo", color: "#fcf75f", x: 10, y: 10, width: 300, height: 240, collapsed: 1 }],
        notes: [
          {
            id: "n1", board_id: "b1", group_id: null, title: "Hola", body: "Mundo", color: "yellow", tags_json: "[]",
            pinned: 0, archived: 0, trashed_at: null, sort_order: 0, x: 40, y: 40, width: 240, height: 200,
            reminder_at: null, created_at: 1, updated_at: 1,
          },
          {
            id: "n2", board_id: "b1", group_id: "g1", title: "Panel", body: "Texto", color: "#5f8efc", color_style: "panel", tags_json: "[]",
            pinned: 0, archived: 0, trashed_at: null, sort_order: 1, x: 50, y: 50, width: 240, height: 200,
            reminder_at: null, created_at: 1, updated_at: 1,
          },
        ],
      });
    });

    const bytes = await serializeStickies(db);
    expect(bytes).not.toBeNull();
    const parsed = validateStickies(JSON.parse(new TextDecoder().decode(bytes!)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.groups[0]?.collapsed).toBe(1);
      expect(parsed.value.notes).toHaveLength(2);
      expect(parsed.value.notes[0]?.color_style).toBe("fill");
      expect(parsed.value.notes[1]?.color_style).toBe("panel");
    }
  });
});
