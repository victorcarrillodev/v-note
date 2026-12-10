import { describe, it, expect, vi } from "vitest";
import { FakeClock, ok, err, appError } from "@vnote/shared";
import { MemoryRollbackStore } from "./testSupport/memoryRollbackStore";
import { createSafetyRollback, restoreLatestRollback } from "./rollbackService";

const enc = new TextEncoder();

function validUnifiedFiles(pageTitle = "Nota 1"): Map<string, Uint8Array> {
  return new Map<string, Uint8Array>([
    [
      "app/workspaces.json",
      enc.encode(JSON.stringify({ version: 3, workspaces: [{ id: "w1", name: "Personal", isCaptureDefault: true }] })),
    ],
    ["workspaces/w1/workspace.json", enc.encode(JSON.stringify({ formatVersion: 2, id: "w1", name: "Personal", pageCount: 1 }))],
    ["workspaces/w1/data/p1.json", enc.encode(JSON.stringify({ id: "p1", title: pageTitle }))],
  ]);
}

describe("rollbackService (T-041)", () => {
  it("createSafetyRollback guarda el snapshot con id y fecha del reloj, ejecuta prune(keepLast) y devuelve meta", async () => {
    const store = new MemoryRollbackStore();
    const clock = new FakeClock(1_000);
    const pruneSpy = vi.spyOn(store, "prune");

    const r1 = await createSafetyRollback({
      store,
      files: validUnifiedFiles("v1"),
      summary: { workspaceCount: 1, pageCount: 1 },
      reason: "sync-conflict",
      clock,
      keepLast: 2,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) throw new Error(r1.error.message);
    expect(r1.value.createdAt).toBe(1_000);
    expect(r1.value.reason).toBe("sync-conflict");
    expect(r1.value.workspaceCount).toBe(1);
    expect(r1.value.pageCount).toBe(1);

    clock.advance(500);
    const r2 = await createSafetyRollback({
      store,
      files: validUnifiedFiles("v2"),
      summary: { workspaceCount: 1, pageCount: 2 },
      reason: "revision-restore",
      clock,
      keepLast: 2,
    });
    expect(r2.ok).toBe(true);

    clock.advance(500);
    const r3 = await createSafetyRollback({
      store,
      files: validUnifiedFiles("v3"),
      summary: { workspaceCount: 1, pageCount: 3 },
      reason: "manual-snapshot-import",
      clock,
      keepLast: 2,
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) throw new Error(r3.error.message);

    expect(pruneSpy).toHaveBeenCalledWith(2);
    expect(await store.load(r1.value.id)).toBeNull();
    expect((await store.latest())?.id).toBe(r3.value.id);
  });

  it("restoreLatestRollback recupera el último rollback válido y llama a applySnapshot", async () => {
    const store = new MemoryRollbackStore();
    const clock = new FakeClock(5_000);
    const files = validUnifiedFiles("Original");

    const created = await createSafetyRollback({
      store,
      files,
      summary: { workspaceCount: 1, pageCount: 1 },
      reason: "before-restore",
      clock,
    });
    expect(created.ok).toBe(true);

    let applied: Map<string, Uint8Array> | null = null;
    const restored = await restoreLatestRollback({
      store,
      applySnapshot: async (f) => {
        applied = f;
        return ok(undefined);
      },
    });

    expect(restored.ok).toBe(true);
    if (!restored.ok) throw new Error(restored.error.message);
    expect(restored.value.meta.reason).toBe("before-restore");
    expect(applied).not.toBeNull();
    expect(applied!.has("app/workspaces.json")).toBe(true);
  });

  it("restoreLatestRollback soporta rollbackId específico y devuelve error claro si no existe o está dañado sin llamar a applySnapshot", async () => {
    const store = new MemoryRollbackStore();
    const applySpy = vi.fn(async () => ok(undefined));

    const emptyRes = await restoreLatestRollback({ store, applySnapshot: applySpy });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.error.code).toBe("NOT_FOUND");
    expect(applySpy).not.toHaveBeenCalled();

    // Rollback dañado (sin app/workspaces.json) -> splitUnifiedBackup debe fallar antes de applySnapshot
    await store.save(
      { id: "rb-corrupt", createdAt: 100, reason: "corrupt", workspaceCount: 1, pageCount: 0 },
      new Map([["basura.txt", enc.encode("no-valido")]]),
    );
    const corruptRes = await restoreLatestRollback({ store, applySnapshot: applySpy, rollbackId: "rb-corrupt" });
    expect(corruptRes.ok).toBe(false);
    if (!corruptRes.ok) expect(corruptRes.error.code).toBe("INVALID");
    expect(applySpy).not.toHaveBeenCalled();

    // Propagación de error si applySnapshot falla
    const clock = new FakeClock(200);
    const validRb = await createSafetyRollback({
      store,
      files: validUnifiedFiles(),
      summary: { workspaceCount: 1, pageCount: 1 },
      reason: "ok",
      clock,
    });
    if (!validRb.ok) throw new Error("fail");
    const failApply = await restoreLatestRollback({
      store,
      rollbackId: validRb.value.id,
      applySnapshot: async () => err(appError("STORAGE", "Disco lleno")),
    });
    expect(failApply.ok).toBe(false);
    if (!failApply.ok) expect(failApply.error.code).toBe("STORAGE");
  });
});
