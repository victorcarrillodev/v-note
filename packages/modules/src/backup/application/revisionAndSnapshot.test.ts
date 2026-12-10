import { describe, it, expect, vi } from "vitest";
import { FakeClock, ok, err } from "@vnote/shared";
import type { BackupDestination, RemoteRevision } from "../domain/destination";
import { encodeSnapshotPackage } from "../domain/snapshotPackage";
import { MemoryRollbackStore } from "./testSupport/memoryRollbackStore";
import {
  listRemoteRevisions,
  restoreFromRevision,
  exportManualSnapshot,
  importManualSnapshot,
} from "./revisionRestore";

const enc = new TextEncoder();

function snapshotFiles(title: string): Map<string, Uint8Array> {
  return new Map<string, Uint8Array>([
    [
      "app/workspaces.json",
      enc.encode(JSON.stringify({ version: 3, workspaces: [{ id: "w1", name: "Personal", isCaptureDefault: true }] })),
    ],
    ["workspaces/w1/workspace.json", enc.encode(JSON.stringify({ formatVersion: 2, id: "w1", name: "Personal", pageCount: 1 }))],
    ["workspaces/w1/data/p1.json", enc.encode(JSON.stringify({ id: "p1", title }))],
  ]);
}

function makeRevisionDest(opts: {
  revisions?: RemoteRevision[];
  byRevision?: Record<string, Map<string, Uint8Array>>;
  withHistory?: boolean;
}): BackupDestination {
  const base: BackupDestination = {
    kind: "github",
    async checkConnection() {
      return ok({ kind: "github", label: "o/r", writable: true });
    },
    async readManifest() {
      return ok(null);
    },
    async applyChanges(c) {
      return ok({ manifest: c.nextManifest, uploaded: 0, updated: 0, removed: 0 });
    },
    async downloadAll() {
      return ok(new Map());
    },
  };
  if (opts.withHistory === false) return base;
  return {
    ...base,
    async listRevisions() {
      return ok(opts.revisions ?? []);
    },
    async downloadRevision(revisionId) {
      const f = opts.byRevision?.[revisionId];
      return f
        ? ok(f)
        : err({ kind: "INVALID", message: "Revisión no encontrada", retryable: false });
    },
  };
}

describe("revisionRestore (T-055 y T-056)", () => {
  it("T-055: listRemoteRevisions devuelve error claro si el destino no admite historial y lista cuando sí lo admite", async () => {
    const noHistory = makeRevisionDest({ withHistory: false });
    const rNo = await listRemoteRevisions(noHistory);
    expect(rNo.ok).toBe(false);
    if (!rNo.ok) {
      expect(rNo.error.kind).toBe("INVALID");
      expect(rNo.error.retryable).toBe(false);
    }

    const withHistory = makeRevisionDest({
      revisions: [{ id: "rev-2", createdAt: 2000, label: "Segundo" }],
    });
    const rYes = await listRemoteRevisions(withHistory);
    expect(rYes.ok).toBe(true);
    if (rYes.ok) expect(rYes.value).toEqual([{ id: "rev-2", createdAt: 2000, label: "Segundo" }]);
  });

  it("T-055: restoreFromRevision crea rollback automático, aplica snapshot y llama onPropagate o onPauseSync según propagateToRemote", async () => {
    const revFiles = snapshotFiles("Versión antigua");
    const currentFiles = snapshotFiles("Versión actual");
    const dest = makeRevisionDest({ byRevision: { "rev-1": revFiles } });
    const rollbackStore = new MemoryRollbackStore();
    const clock = new FakeClock(10_000);

    const applied: Map<string, Uint8Array>[] = [];
    const onPropagate = vi.fn(async () => {});
    const onPauseSync = vi.fn(async () => {});

    // Caso 1: propagateToRemote = true
    const r1 = await restoreFromRevision({
      dest,
      revisionId: "rev-1",
      rollbackStore,
      buildCurrentSnapshot: async () => currentFiles,
      applySnapshot: async (f) => {
        applied.push(f);
        return ok(undefined);
      },
      clock,
      propagateToRemote: true,
      onPropagate,
      onPauseSync,
    });

    expect(r1.ok).toBe(true);
    if (!r1.ok) throw new Error(r1.error.message);
    expect(r1.value.rollback.reason).toBe("revision-restore");
    expect(applied).toHaveLength(1);
    expect(new TextDecoder().decode(applied[0]!.get("workspaces/w1/data/p1.json"))).toContain("Versión antigua");
    const rbFiles = await rollbackStore.load(r1.value.rollback.id);
    expect(new TextDecoder().decode(rbFiles!.get("workspaces/w1/data/p1.json"))).toContain("Versión actual");
    expect(onPropagate).toHaveBeenCalledTimes(1);
    expect(onPauseSync).not.toHaveBeenCalled();

    // Caso 2: propagateToRemote = false
    clock.advance(1_000);
    const r2 = await restoreFromRevision({
      dest,
      revisionId: "rev-1",
      rollbackStore,
      buildCurrentSnapshot: async () => currentFiles,
      applySnapshot: async () => ok(undefined),
      clock,
      propagateToRemote: false,
      onPropagate,
      onPauseSync,
    });
    expect(r2.ok).toBe(true);
    expect(onPropagate).toHaveBeenCalledTimes(1);
    expect(onPauseSync).toHaveBeenCalledTimes(1);
  });

  it("T-055: si la revisión descargada está dañada no crea rollback ni llama a applySnapshot", async () => {
    const dest = makeRevisionDest({
      byRevision: { "rev-bad": new Map([["solo-basura.txt", enc.encode("x")]]) },
    });
    const rollbackStore = new MemoryRollbackStore();
    const applySpy = vi.fn(async () => ok(undefined));
    const onPropagate = vi.fn();

    const res = await restoreFromRevision({
      dest,
      revisionId: "rev-bad",
      rollbackStore,
      buildCurrentSnapshot: async () => snapshotFiles("Actual"),
      applySnapshot: applySpy,
      clock: new FakeClock(1_000),
      propagateToRemote: true,
      onPropagate,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID");
    expect(await rollbackStore.latest()).toBeNull();
    expect(applySpy).not.toHaveBeenCalled();
    expect(onPropagate).not.toHaveBeenCalled();
  });

  it("T-056: exportManualSnapshot e importManualSnapshot hacen ida y vuelta con rollback automático", async () => {
    const clock = new FakeClock(20_000);
    const sourceFiles = snapshotFiles("Exportado");

    const exported = await exportManualSnapshot({
      buildCurrentSnapshot: async () => sourceFiles,
      formatVersion: 2,
      clock,
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) throw new Error(exported.error.message);
    expect(exported.value.fileCount).toBe(3);
    expect(exported.value.createdAt).toBe(20_000);

    const rollbackStore = new MemoryRollbackStore();
    const currentFiles = snapshotFiles("Local previo");
    let applied: Map<string, Uint8Array> | null = null;
    clock.advance(500);

    const imported = await importManualSnapshot({
      bytes: exported.value.bytes,
      rollbackStore,
      buildCurrentSnapshot: async () => currentFiles,
      applySnapshot: async (f) => {
        applied = f;
        return ok(undefined);
      },
      clock,
      maxSupportedFormatVersion: 2,
    });

    expect(imported.ok).toBe(true);
    if (!imported.ok) throw new Error(imported.error.message);
    expect(imported.value.formatVersion).toBe(2);
    expect(imported.value.createdAt).toBe(20_000);
    expect(imported.value.rollback.reason).toBe("manual-snapshot-import");
    expect(applied).not.toBeNull();
    expect(new TextDecoder().decode(applied!.get("workspaces/w1/data/p1.json"))).toContain("Exportado");
    const rb = await rollbackStore.load(imported.value.rollback.id);
    expect(new TextDecoder().decode(rb!.get("workspaces/w1/data/p1.json"))).toContain("Local previo");
  });

  it("T-056: importManualSnapshot rechaza snapshot corrupto o de versión superior sin crear rollback ni aplicar cambios", async () => {
    const rollbackStore = new MemoryRollbackStore();
    const applySpy = vi.fn(async () => ok(undefined));

    // Paquete corrupto
    const corruptRes = await importManualSnapshot({
      bytes: enc.encode("{corrupto"),
      rollbackStore,
      buildCurrentSnapshot: async () => snapshotFiles("Actual"),
      applySnapshot: applySpy,
      clock: new FakeClock(1_000),
      maxSupportedFormatVersion: 2,
    });
    expect(corruptRes.ok).toBe(false);
    if (!corruptRes.ok) expect(corruptRes.error.code).toBe("INVALID");
    expect(await rollbackStore.latest()).toBeNull();
    expect(applySpy).not.toHaveBeenCalled();

    // Versión futura > maxSupportedFormatVersion
    const futureBytes = await encodeSnapshotPackage(snapshotFiles("Futuro"), { formatVersion: 5, createdAt: 999 });
    const futureRes = await importManualSnapshot({
      bytes: futureBytes,
      rollbackStore,
      buildCurrentSnapshot: async () => snapshotFiles("Actual"),
      applySnapshot: applySpy,
      clock: new FakeClock(1_000),
      maxSupportedFormatVersion: 2,
    });
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) expect(futureRes.error.code).toBe("UNSUPPORTED_VERSION");
    expect(await rollbackStore.latest()).toBeNull();
    expect(applySpy).not.toHaveBeenCalled();
  });
});
