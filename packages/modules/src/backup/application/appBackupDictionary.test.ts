// T-20 (S7): el diccionario personal entra en el respaldo como archivo propio y determinista.
import { describe, it, expect } from "vitest";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { AppBackupService } from "./appBackupService";
import { splitUnifiedBackup } from "./restoreAll";

const dec = new TextDecoder();
async function build(words?: () => string[] | null) {
  const clock = new FakeClock(1_000);
  const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  await mgr.create({ name: "Personal" });
  const svc = new AppBackupService({ workspaces: mgr, assetsFor: () => new MemoryAssetStore(), clock, ...(words ? { personalDictionary: words } : {}) });
  return (await svc.buildLocalState()).files;
}

describe("respaldo del diccionario personal", () => {
  it("escribe app/personal-dictionary.txt ordenado y sin duplicados", async () => {
    const files = await build(() => ["vite", "Tauri", "tauri"]);
    expect(dec.decode(files.get("app/personal-dictionary.txt"))).toBe("tauri\nvite\n");
  });
  it("es determinista: el orden de entrada no cambia los bytes", async () => {
    const a = await build(() => ["a", "b", "c"]);
    const b = await build(() => ["c", "a", "b"]);
    expect(a.get("app/personal-dictionary.txt")).toEqual(b.get("app/personal-dictionary.txt"));
  });
  it("si se quitó la última palabra el archivo queda vacío, y se puede restaurar (spec 018)", async () => {
    const files = await build(() => []);
    expect(files.get("app/personal-dictionary.txt")?.byteLength).toBe(0);
    const split = splitUnifiedBackup(files);
    expect(split.ok && split.value.personalDictionary).toEqual([]);
  });
  it("si nunca se usó, o sin la dependencia, no hay archivo", async () => {
    expect((await build(() => null)).has("app/personal-dictionary.txt")).toBe(false);
    expect((await build()).has("app/personal-dictionary.txt")).toBe(false);
  });
  it("splitUnifiedBackup devuelve las palabras del respaldo (y [] si no hay)", async () => {
    const withWords = splitUnifiedBackup(await build(() => ["beta", "alfa"]));
    expect(withWords.ok && withWords.value.personalDictionary).toEqual(["alfa", "beta"]);
    const without = splitUnifiedBackup(await build());
    expect(without.ok && without.value.personalDictionary).toEqual([]);
  });
});
