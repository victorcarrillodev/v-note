// Spec 013, T-002: red de seguridad del refactor. El respaldo unificado de un espacio de ejemplo
// debe salir idéntico byte a byte (ids fijos) antes y después de cada tarea.
import { describe, it, expect, vi, afterEach } from "vitest";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore, PageService } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { AppBackupService } from "./appBackupService";

describe("respaldo unificado de referencia (spec 013, T-002)", () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it("el estado local de un espacio de ejemplo coincide con el archivo dorado", async () => {
    let n = 0;
    vi.spyOn(globalThis.crypto, "randomUUID").mockImplementation(() => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`);
    const clock = new FakeClock(Date.UTC(2026, 11, 17, 12, 0));
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const ws = await mgr.create({ name: "Estudio", id: "ws-1" });
    if (!ws.ok) throw new Error("create");
    await mgr.setColor("ws-1", "#ff5500");
    const opened = await mgr.open("ws-1");
    if (!opened.ok) throw new Error("open");
    const pages = new PageService(opened.value.store, clock);
    const root = await pages.create({ title: "Sistemas operativos" });
    if (!root.ok) throw new Error("page");
    clock.advance(1_000);
    await pages.create({ title: "Procesos", parentId: root.value.id });
    clock.advance(1_000);
    await pages.create({ title: "Memoria virtual" });

    const assets = new MemoryAssetStore();
    await assets.put(new Uint8Array([1, 2, 3]));
    const svc = new AppBackupService({
      workspaces: mgr,
      assetsFor: () => assets,
      clock,
      device: { deviceId: "dev-a", deviceName: "Laptop" },
      tombstones: () => [{ kind: "page", id: "p-old", workspaceId: "ws-1", deletedAt: 500, deviceId: "dev-a" }],
      portablePreferences: () => ({ theme: "forest", lang: "es-MX" }),
    });

    const { files } = await svc.buildLocalState({ maxAssetBytes: 1_000 });
    const out: Record<string, string> = {};
    for (const path of [...files.keys()].sort()) out[path] = new TextDecoder().decode(files.get(path)!);
    await expect(JSON.stringify(out, null, 2) + "\n").toMatchFileSnapshot("./golden/app-backup.json");
  });
});
