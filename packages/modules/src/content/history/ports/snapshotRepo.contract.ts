// T-044 (spec 015): suite de contrato de SnapshotRepo. La ejecuta toda implementación del puerto.
import { describe, it, expect, beforeEach } from "vitest";
import type { FakeClock } from "@vnote/shared";
import type { SnapshotRepo } from "./snapshotRepo";

/** `create` devuelve el repositorio, su reloj falso y una forma de crear páginas (las instantáneas exigen página existente). */
export type SnapshotRepoFixture = { repo: SnapshotRepo; clock: FakeClock; addPage: (id: string) => Promise<void> };

export function runSnapshotRepoContract(name: string, create: () => Promise<SnapshotRepoFixture>) {
  describe(`contrato SnapshotRepo: ${name}`, () => {
    let f: SnapshotRepoFixture;
    beforeEach(async () => {
      f = await create();
      await f.addPage("p1");
      await f.addPage("p2");
    });

    it("lo guardado se lee igual, con la hora del reloj y el contenido intacto", async () => {
      f.clock.set(5_000);
      const s = await f.repo.add("p1", new Uint8Array([1, 2, 255]));
      expect(s).toMatchObject({ pageId: "p1", createdAt: 5_000 });
      const got = await f.repo.get(s.id);
      expect(got).toMatchObject({ id: s.id, pageId: "p1", createdAt: 5_000 });
      expect([...got!.content]).toEqual([1, 2, 255]);
    });

    it("get de un id inexistente devuelve null", async () => {
      expect(await f.repo.get("no-existe")).toBeNull();
    });

    it("no guarda instantáneas de una página inexistente", async () => {
      await expect(f.repo.add("no-existe", new Uint8Array([1]))).rejects.toThrow();
    });

    it("list devuelve solo las de la página, de la más nueva a la más vieja y sin contenido", async () => {
      for (const t of [1_000, 3_000, 2_000]) { f.clock.set(t); await f.repo.add("p1", new Uint8Array([t / 1_000])); }
      await f.repo.add("p2", new Uint8Array([9]));
      const list = await f.repo.list("p1");
      expect(list.map((s) => s.createdAt)).toEqual([3_000, 2_000, 1_000]);
      expect(list.every((s) => s.pageId === "p1" && !("content" in s))).toBe(true);
      expect(await f.repo.list("sin-historial")).toEqual([]);
    });

    it("deleteOld deja solo las más recientes de esa página y no toca las demás", async () => {
      for (let t = 1; t <= 5; t++) { f.clock.set(t * 1_000); await f.repo.add("p1", new Uint8Array([t])); }
      await f.repo.add("p2", new Uint8Array([9]));
      expect(await f.repo.deleteOld("p1", 3)).toBe(2);
      expect((await f.repo.list("p1")).map((s) => s.createdAt)).toEqual([5_000, 4_000, 3_000]);
      expect(await f.repo.list("p2")).toHaveLength(1);
      expect(await f.repo.deleteOld("p1", 3)).toBe(0);
    });
  });
}
