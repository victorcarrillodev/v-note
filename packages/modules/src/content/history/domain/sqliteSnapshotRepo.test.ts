// T-043, T-044 (spec 015): SqliteSnapshotRepo cumple el contrato de SnapshotRepo sobre el adaptador de pruebas (node:sqlite).
import { describe, expect, it } from "vitest";
import { FakeClock } from "@vnote/shared";
import { createNodeSqliteStore } from "../../db/application/testSupport/nodeSqliteStore";
import { migrate } from "../../db/domain/migrate";
import { migrations } from "../../db/domain/migrations";
import { runSnapshotRepoContract } from "../ports/snapshotRepo.contract";
import { SqliteSnapshotRepo } from "./sqliteSnapshotRepo";

async function fixture() {
  const db = await createNodeSqliteStore(":memory:");
  await migrate(db, migrations);
  const clock = new FakeClock(1_000);
  const addPage = (id: string) => db.exec("INSERT INTO pages(id, position, created_at, updated_at) VALUES (?, 'a0', 0, 0)", [id]);
  return { db, clock, addPage, repo: new SqliteSnapshotRepo(db, clock) };
}

runSnapshotRepoContract("SQLite (node:sqlite)", fixture);

describe("SqliteSnapshotRepo", () => {
  it("al borrar la página definitivamente se borra su historial (CASCADE)", async () => {
    const f = await fixture();
    await f.addPage("p");
    const s = await f.repo.add("p", new Uint8Array([1]));
    await f.db.exec("DELETE FROM pages WHERE id = 'p'");
    expect(await f.repo.get(s.id)).toBeNull();
  });

  it("persiste y lee sourceDeviceName, sourceKind y createdAt explícito", async () => {
    const f = await fixture();
    await f.addPage("p");
    const auto = await f.repo.add("p", new Uint8Array([1]));
    expect(auto.sourceDeviceName).toBeNull();
    expect(auto.sourceKind).toBeNull();

    const conflict = await f.repo.add("p", new Uint8Array([2, 3]), {
      createdAt: 42_000,
      sourceDeviceName: "Laptop Windows",
      sourceKind: "sync_merge",
    });
    expect(conflict).toMatchObject({
      pageId: "p",
      createdAt: 42_000,
      sourceDeviceName: "Laptop Windows",
      sourceKind: "sync_merge",
    });

    const list = await f.repo.list("p");
    expect(list.map((s) => ({ id: s.id, sourceDeviceName: s.sourceDeviceName, sourceKind: s.sourceKind }))).toEqual([
      { id: conflict.id, sourceDeviceName: "Laptop Windows", sourceKind: "sync_merge" },
      { id: auto.id, sourceDeviceName: null, sourceKind: null },
    ]);

    const got = await f.repo.get(conflict.id);
    expect(got).toMatchObject({
      id: conflict.id,
      createdAt: 42_000,
      sourceDeviceName: "Laptop Windows",
      sourceKind: "sync_merge",
    });
    expect([...got!.content]).toEqual([2, 3]);
  });

  it("deleteOld conserva instantáneas recientes de conflicto cuando hay automáticas más nuevas", async () => {
    const f = await fixture();
    await f.addPage("p");
    const c = await f.repo.add("p", new Uint8Array([9]), {
      createdAt: 100,
      sourceDeviceName: "PC Casa",
      sourceKind: "conflict_resolution",
    });
    for (let i = 1; i <= 4; i++) {
      f.clock.set(i * 1_000);
      await f.repo.add("p", new Uint8Array([i]));
    }
    expect(await f.repo.deleteOld("p", 3)).toBe(2);
    const kept = await f.repo.list("p");
    expect(kept).toHaveLength(3);
    expect(kept.some((s) => s.id === c.id)).toBe(true);
  });
});
