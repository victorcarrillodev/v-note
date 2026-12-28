import { describe, it, expect } from "vitest";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "./testSupport/memoryPorts";
import { FakeClock } from "@vnote/shared";
import { WorkspaceManager } from "./workspaceManager";

describe("aviso de escritura por espacio", () => {
  it("avisa con el id del espacio al escribir (exec y transacción) y no al leer", async () => {
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1_000));
    const seen: string[] = [];
    const off = mgr.onWrite((id) => seen.push(id));
    const created = await mgr.create({ name: "A" });
    if (!created.ok) throw new Error("create");
    const id = created.value.id;
    const opened = await mgr.open(id);
    if (!opened.ok) throw new Error("open");
    const { store } = opened.value;

    seen.length = 0;
    await store.query("SELECT 1 AS x");
    expect(seen).toEqual([]);

    await store.exec("CREATE TABLE IF NOT EXISTS t_notify (a INTEGER)");
    expect(seen).toEqual([id]);

    seen.length = 0;
    await store.transaction(async (tx) => { await tx.exec("INSERT INTO t_notify (a) VALUES (1)"); });
    expect(seen).toEqual([id]);

    off();
    seen.length = 0;
    await store.exec("INSERT INTO t_notify (a) VALUES (2)");
    expect(seen).toEqual([]);
  });

  it("un exec o una transacción que fallan no avisan", async () => {
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1_000));
    const seen: string[] = [];
    mgr.onWrite((id) => seen.push(id));
    const created = await mgr.create({ name: "A" });
    if (!created.ok) throw new Error("create");
    const id = created.value.id;
    const first = await mgr.open(id);
    if (!first.ok) throw new Error("open");
    seen.length = 0;
    await expect(first.value.store.exec("INSERT INTO tabla_inexistente VALUES (1)")).rejects.toBeTruthy();
    await expect(first.value.store.transaction(async () => { throw new Error("falla"); })).rejects.toThrow("falla");
    expect(seen).toEqual([]);

    await first.value.store.exec("CREATE TABLE IF NOT EXISTS t3 (a INTEGER)");
    expect(seen).toEqual([id]); // y una escritura correcta posterior sí avisa
  });

  it("withoutWriteNotification suprime el eco durante sincronización/restauración remota y lo reactiva al terminar", async () => {
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1_000));
    const seen: string[] = [];
    mgr.onWrite((id) => seen.push(id));
    const created = await mgr.create({ name: "A" });
    if (!created.ok) throw new Error("create");
    const id = created.value.id;
    const opened = await mgr.open(id);
    if (!opened.ok) throw new Error("open");
    seen.length = 0;

    await mgr.withoutWriteNotification(async () => {
      await opened.value.store.exec("CREATE TABLE IF NOT EXISTS t_sync (a INTEGER)");
      await opened.value.store.transaction(async (tx) => {
        await tx.exec("INSERT INTO t_sync (a) VALUES (42)");
      });
    });
    expect(seen).toEqual([]);

    await opened.value.store.exec("INSERT INTO t_sync (a) VALUES (99)");
    expect(seen).toEqual([id]);
  });

  it("no dispara onWrite al escribir únicamente en tablas locales no sincronizadas como page_visits (RF-98)", async () => {
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1_000));
    const seen: string[] = [];
    mgr.onWrite((id) => seen.push(id));
    const created = await mgr.create({ name: "Estudio" });
    if (!created.ok) throw new Error("create");
    const id = created.value.id;
    const opened = await mgr.open(id);
    if (!opened.ok) throw new Error("open");
    const { store } = opened.value;

    await store.exec(
      "INSERT INTO pages(id, parent_id, position, title, created_at, updated_at) VALUES ('p1', NULL, 'a0', 'Nota', 1000, 1000)",
    );
    seen.length = 0;

    // Abrir/visitar una página y escribir en tablas efímeras locales no marca el espacio como modificado
    await store.exec("INSERT OR REPLACE INTO page_visits(page_id, visited_at) VALUES (?, ?)", ["p1", 2_000]);
    await store.exec("INSERT OR REPLACE INTO quick_capture_draft(id, text, updated_at) VALUES (1, 'borrador', 2000)");
    await store.exec("DELETE FROM quick_capture_draft WHERE id = 1");
    await store.exec("INSERT INTO page_snapshots(id, page_id, created_at, content) VALUES ('s1', 'p1', 2000, x'01')");
    await store.transaction(async (tx) => {
      await tx.exec("INSERT OR REPLACE INTO asset_text(hash, text) VALUES ('h1', 'pdf')");
      await tx.exec("INSERT INTO backup_runs(started_at, finished_at, status) VALUES (1, 2, 'success')");
    });
    expect(seen).toEqual([]);

    // Una transacción mixta (tabla local + tabla sincronizada) sí debe avisar
    await store.transaction(async (tx) => {
      await tx.exec("INSERT OR REPLACE INTO page_visits(page_id, visited_at) VALUES ('p1', 3000)");
      await tx.exec("UPDATE pages SET title = 'Editada' WHERE id = 'p1'");
    });
    expect(seen).toEqual([id]);
  });
});
