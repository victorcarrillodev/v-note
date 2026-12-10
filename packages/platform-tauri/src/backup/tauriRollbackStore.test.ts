import { describe, it, expect } from "vitest";
import { runRollbackStoreContract } from "@vnote/modules/backup/contract/rollbackStore";
import type { TauriFsPort } from "./tauriSyncStateStore";
import { TauriRollbackStore } from "./tauriRollbackStore";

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

runRollbackStoreContract("TauriRollbackStore", async () => {
  const { fs } = createFakeFs();
  return new TauriRollbackStore(fs, "rollbacks");
});

describe("TauriRollbackStore (escritura atómica y seguridad)", () => {
  it("escribe paquete e índice usando archivo temporal + rename", async () => {
    const { fs, files, ops } = createFakeFs();
    const store = new TauriRollbackStore(fs, "rollbacks");

    await store.save(
      { id: "rb-1", createdAt: 1000, reason: "manual", workspaceCount: 1, pageCount: 2 },
      new Map([["a.txt", new TextEncoder().encode("hola")]]),
    );

    expect(ops).toContain("write:rollbacks/rb-1.json.tmp");
    expect(ops).toContain("rename:rollbacks/rb-1.json.tmp->rollbacks/rb-1.json");
    expect(ops).toContain("write:rollbacks/index.json.tmp");
    expect(ops).toContain("rename:rollbacks/index.json.tmp->rollbacks/index.json");
    expect(files.has("rollbacks/rb-1.json")).toBe(true);
    expect(files.has("rollbacks/index.json")).toBe(true);
  });

  it("rechaza identificadores de rollback con rutas peligrosas", async () => {
    const { fs } = createFakeFs();
    const store = new TauriRollbackStore(fs, "rollbacks");
    expect(await store.load("../secret")).toBeNull();
  });
});
