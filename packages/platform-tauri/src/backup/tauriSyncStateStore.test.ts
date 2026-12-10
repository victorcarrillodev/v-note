import { describe, it, expect } from "vitest";
import { runSyncStateStoreContract } from "@vnote/modules/backup/contract/syncStateStore";
import { TauriSyncStateStore, type TauriFsPort } from "./tauriSyncStateStore";

function createFakeFs(): { fs: TauriFsPort; files: Map<string, Uint8Array>; ops: string[] } {
  const files = new Map<string, Uint8Array>();
  const ops: string[] = [];
  const fs: TauriFsPort = {
    async readFile(path) {
      ops.push(`read:${path}`);
      const b = files.get(path);
      return b ? new Uint8Array(b) : null;
    },
    async writeFile(path, bytes) {
      ops.push(`write:${path}`);
      files.set(path, new Uint8Array(bytes));
    },
    async renameFile(from, to) {
      ops.push(`rename:${from}->${to}`);
      const b = files.get(from);
      if (!b) throw new Error(`missing temp file: ${from}`);
      files.set(to, b);
      files.delete(from);
    },
    async removeFile(path) {
      ops.push(`remove:${path}`);
      files.delete(path);
    },
  };
  return { fs, files, ops };
}

runSyncStateStoreContract("TauriSyncStateStore", async () => {
  const { fs } = createFakeFs();
  return new TauriSyncStateStore(fs, "sync-state.json");
});

describe("TauriSyncStateStore (escritura atómica y tolerancia)", () => {
  it("escribe primero en archivo temporal y luego renombra al archivo final", async () => {
    const { fs, files, ops } = createFakeFs();
    const store = new TauriSyncStateStore(fs, "sync/state.json");

    await store.save({
      deviceId: "dev-t",
      deviceName: "Linux Desktop",
      destinationFingerprint: "local:/tmp/b",
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [],
      lastSyncAt: 1234,
    });

    expect(ops).toEqual([
      "write:sync/state.json.tmp",
      "rename:sync/state.json.tmp->sync/state.json",
    ]);
    expect(files.has("sync/state.json")).toBe(true);
    expect(files.has("sync/state.json.tmp")).toBe(false);
  });

  it("devuelve null si el JSON persistido está corrupto", async () => {
    const { fs, files } = createFakeFs();
    files.set("sync-state.json", new TextEncoder().encode("{corrupto"));
    const store = new TauriSyncStateStore(fs, "sync-state.json");
    expect(await store.load()).toBeNull();
  });
});
