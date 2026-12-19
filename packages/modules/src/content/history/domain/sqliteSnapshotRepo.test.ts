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
});
