import { describe, it, expect, beforeEach } from "vitest";
import type { RollbackMeta, RollbackStore } from "../../ports/rollbackPort";

const enc = new TextEncoder();

export function runRollbackStoreContract(name: string, create: () => Promise<RollbackStore>) {
  describe(`contrato RollbackStore: ${name}`, () => {
    let store: RollbackStore;

    beforeEach(async () => {
      store = await create();
    });

    it("devuelve null en latest() y load() cuando no hay puntos de seguridad", async () => {
      expect(await store.latest()).toBeNull();
      expect(await store.load("missing")).toBeNull();
    });

    it("guarda y recupera archivos binarios y de texto íntegros por id", async () => {
      const meta: RollbackMeta = {
        id: "rb-1",
        createdAt: 1000,
        reason: "Antes de restaurar desde la nube",
        workspaceCount: 2,
        pageCount: 10,
      };
      const bin = new Uint8Array([0, 1, 127, 255]);
      const files = new Map<string, Uint8Array>([
        ["app/workspaces.json", enc.encode('{"version":4}')],
        ["workspaces/w1/assets/deadbeef", bin],
      ]);

      await store.save(meta, files);
      // Mutación externa posterior no debe alterar lo guardado
      files.set("extra.txt", enc.encode("extra"));
      bin[0] = 99;

      expect(await store.latest()).toEqual(meta);
      const loaded = await store.load("rb-1");
      expect(loaded).not.toBeNull();
      expect(Array.from(loaded!.keys()).sort()).toEqual([
        "app/workspaces.json",
        "workspaces/w1/assets/deadbeef",
      ]);
      expect(loaded!.get("app/workspaces.json")).toEqual(enc.encode('{"version":4}'));
      expect(loaded!.get("workspaces/w1/assets/deadbeef")).toEqual(new Uint8Array([0, 1, 127, 255]));
    });

    it("latest() devuelve siempre el rollback más reciente por createdAt", async () => {
      const m1: RollbackMeta = { id: "rb-1", createdAt: 1000, reason: "uno", workspaceCount: 1, pageCount: 1 };
      const m2: RollbackMeta = { id: "rb-2", createdAt: 3000, reason: "dos", workspaceCount: 1, pageCount: 2 };
      const m3: RollbackMeta = { id: "rb-3", createdAt: 2000, reason: "tres", workspaceCount: 1, pageCount: 3 };

      await store.save(m1, new Map([["a.txt", enc.encode("1")]]));
      await store.save(m2, new Map([["a.txt", enc.encode("2")]]));
      await store.save(m3, new Map([["a.txt", enc.encode("3")]]));

      expect(await store.latest()).toEqual(m2);
    });

    it("prune(keepLast) conserva los N más recientes y elimina los anteriores", async () => {
      await store.save(
        { id: "rb-1", createdAt: 1000, reason: "r1", workspaceCount: 1, pageCount: 1 },
        new Map([["a.txt", enc.encode("1")]]),
      );
      await store.save(
        { id: "rb-2", createdAt: 2000, reason: "r2", workspaceCount: 1, pageCount: 2 },
        new Map([["a.txt", enc.encode("2")]]),
      );
      await store.save(
        { id: "rb-3", createdAt: 3000, reason: "r3", workspaceCount: 1, pageCount: 3 },
        new Map([["a.txt", enc.encode("3")]]),
      );

      await store.prune(2);

      expect(await store.load("rb-1")).toBeNull();
      expect(await store.load("rb-2")).not.toBeNull();
      expect(await store.load("rb-3")).not.toBeNull();
      expect((await store.latest())?.id).toBe("rb-3");

      await store.prune(0);
      expect(await store.latest()).toBeNull();
      expect(await store.load("rb-2")).toBeNull();
    });
  });
}
