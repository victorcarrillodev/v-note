import { describe, it, expect } from "vitest";
import { runRollbackStoreContract } from "@vnote/modules/backup/contract/rollbackStore";
import type { DirLike } from "../assets/opfsAssetStore";
import { WebRollbackStore } from "./webRollbackStore";

class FakeOpfsDir implements DirLike {
  files = new Map<string, Uint8Array>();

  async getFileHandle(name: string, opts?: { create?: boolean }) {
    if (!this.files.has(name) && !opts?.create) {
      throw Object.assign(new Error("no existe"), { name: "NotFoundError" });
    }
    return {
      createWritable: async () => {
        const chunks: Uint8Array[] = [];
        return {
          write: async (data: Uint8Array) => {
            chunks.push(new Uint8Array(data));
          },
          close: async () => {
            const total = chunks.reduce((n, c) => n + c.length, 0);
            const out = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
              out.set(c, offset);
              offset += c.length;
            }
            this.files.set(name, out);
          },
        };
      },
      getFile: async () => ({
        arrayBuffer: async () => {
          const f = this.files.get(name)!;
          return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer;
        },
      }),
    };
  }

  async removeEntry(name: string) {
    if (!this.files.has(name)) {
      throw Object.assign(new Error("no existe"), { name: "NotFoundError" });
    }
    this.files.delete(name);
  }

  async *keys() {
    for (const k of this.files.keys()) yield k;
  }
}

runRollbackStoreContract("WebRollbackStore", async () => new WebRollbackStore(new FakeOpfsDir()));

describe("WebRollbackStore (degradación segura)", () => {
  it("funciona en modo degradado en memoria si OPFS no está disponible o falla", async () => {
    const brokenDir: DirLike = {
      async getFileHandle() {
        throw new Error("SecurityError: OPFS disabled");
      },
      async removeEntry() {
        throw new Error("SecurityError");
      },
      async *keys() {},
    };

    const store = new WebRollbackStore(brokenDir);
    await store.save(
      { id: "rb-mem", createdAt: 2000, reason: "seguridad", workspaceCount: 1, pageCount: 3 },
      new Map([["app/workspaces.json", new TextEncoder().encode("{}")]]),
    );

    expect((await store.latest())?.id).toBe("rb-mem");
    const loaded = await store.load("rb-mem");
    expect(loaded?.get("app/workspaces.json")).toEqual(new TextEncoder().encode("{}"));

    await store.prune(0);
    expect(await store.latest()).toBeNull();
  });
});
