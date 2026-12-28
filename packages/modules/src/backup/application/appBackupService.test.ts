import { describe, it, expect, vi } from "vitest";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore } from "@vnote/modules/content";
import { ok } from "@vnote/shared";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { PageService } from "@vnote/modules/content";
import { AppBackupService } from "./appBackupService";
import { sha256Hex, type BackupDestination, type RemoteManifest } from "../domain/destination";
import { insertStickies } from "../domain/stickies";

function makeDest(): BackupDestination & { written: Map<string, Uint8Array>; manifest: RemoteManifest | null } {
  const written = new Map<string, Uint8Array>();
  let manifest: RemoteManifest | null = null;
  return {
    kind: "local-folder",
    written,
    get manifest() { return manifest; },
    async checkConnection() { return ok({ kind: "local-folder", label: "Test", writable: true }); },
    async readManifest() { return ok(manifest); },
    async applyChanges(ops) {
      for (const f of ops.put) written.set(f.path, f.bytes);
      for (const r of ops.remove) written.delete(r);
      manifest = ops.nextManifest;
      return ok({ manifest, uploaded: ops.put.length, updated: 0, removed: ops.remove.length });
    },
    async downloadAll() { return ok(new Map(written)); },
  };
}

describe("AppBackupService (respaldo unificado)", () => {
  it("junta todos los espacios y preferencias en un solo respaldo y no re-abre espacios no modificados", async () => {
    const clock = new FakeClock(1_000);
    const storage = new MemoryWorkspaceStorage();
    const mgr = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
    const w1 = await mgr.create({ name: "Personal" });
    const w2 = await mgr.create({ name: "Trabajo" });
    if (!w1.ok || !w2.ok) throw new Error("create");
    await mgr.setColor(w1.value.id, "#ff5500");

    const open1 = await mgr.open(w1.value.id);
    if (!open1.ok) throw new Error("open");
    await new PageService(open1.value.store, clock).create({ title: "Nota 1" });

    const assetsMap = new Map<string, MemoryAssetStore>();
    const assetsFor = (loc: string) => {
      let a = assetsMap.get(loc);
      if (!a) { a = new MemoryAssetStore(); assetsMap.set(loc, a); }
      return a;
    };

    const svc = new AppBackupService({
      workspaces: mgr,
      assetsFor,
      clock,
      preferences: () => ({ theme: "dark", lang: "es-MX" }),
    });
    const dest = makeDest();

    const r1 = await svc.syncTo(dest);
    expect(r1.status).toBe("success");
    expect(dest.written.has("app/workspaces.json")).toBe(true);
    expect(dest.written.has("app/preferences.json")).toBe(true);
    expect([...dest.written.keys()].some((k) => k.startsWith(`workspaces/${w1.value.id}/`))).toBe(true);
    expect([...dest.written.keys()].some((k) => k.startsWith(`workspaces/${w2.value.id}/`))).toBe(true);

    // Segunda sincronización marcando solo w1 como sucio: no debe volver a abrir w2
    const openSpy = vi.spyOn(mgr, "open");
    await new PageService(open1.value.store, clock).create({ title: "Nota 2" });
    clock.advance(5_000);
    const r2 = await svc.syncTo(dest, { dirtyWorkspaceIds: new Set([w1.value.id]) });
    expect(r2.status).toBe("success");
    expect(openSpy).toHaveBeenCalledWith(w1.value.id);
    expect(openSpy).not.toHaveBeenCalledWith(w2.value.id);
  });

  it("T-050: buildLocalState y buildManifestV4 generan manifiesto v4 determinista, filtran preferencias portables y reportan adjuntos omitidos", async () => {
    const clock = new FakeClock(10_000);
    const storage = new MemoryWorkspaceStorage();
    const mgr = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
    const w1 = await mgr.create({ name: "Estudio", id: "ws-1" });
    if (!w1.ok) throw new Error("create");
    const open1 = await mgr.open("ws-1");
    if (!open1.ok) throw new Error("open");

    await new PageService(open1.value.store, clock).create({ title: "Nota 1" });
    await new PageService(open1.value.store, clock).create({ title: "Nota 2" });

    const assets = new MemoryAssetStore();
    await assets.put(new Uint8Array([1, 2, 3]));
    const oversized = await assets.put(new Uint8Array(200));

    const svc = new AppBackupService({
      workspaces: mgr,
      assetsFor: () => assets,
      clock,
      device: { deviceId: "dev-a", deviceName: "Laptop" },
      tombstones: () => [
        { kind: "page", id: "p-old", workspaceId: "ws-1", deletedAt: 8_000, deviceId: "dev-a" },
      ],
      portablePreferences: () => ({
        theme: "forest",
        lang: "es-MX",
        token: "secret-token",
        backup_unified: { kind: "github" },
        windowBounds: { x: 0, y: 0 },
      }),
    });

    const localState = await svc.buildLocalState({ maxAssetBytes: 50 });
    expect(localState.summary).toEqual({ workspaceCount: 1, pageCount: 2 });
    expect(localState.maxFormatVersion).toBe(2);
    expect(localState.skipped.some((s) => s.hash === oversized.hash)).toBe(true);

    const prefsRaw = JSON.parse(new TextDecoder().decode(localState.files.get("app/preferences.json")!)) as {
      version: number;
      entries: Record<string, { value: unknown }>;
    };
    expect(prefsRaw.version).toBe(2);
    expect(Object.keys(prefsRaw.entries).sort()).toEqual(["lang", "theme"]);

    const manifest = await svc.buildManifestV4(localState.files, null, {
      revision: "rev-1",
      summary: localState.summary,
      maxFormatVersion: localState.maxFormatVersion,
    });
    expect(manifest.version).toBe(4);
    expect(manifest.maxFormatVersion).toBe(2);
    expect(manifest.revision).toBe("rev-1");
    expect(manifest.deviceId).toBe("dev-a");
    expect(manifest.deviceName).toBe("Laptop");
    expect(manifest.summary).toEqual({ workspaceCount: 1, pageCount: 2 });
    expect(manifest.tombstones).toEqual([
      { kind: "page", id: "p-old", workspaceId: "ws-1", deletedAt: 8_000, deviceId: "dev-a" },
    ]);
  });

  it("T-106: app/workspaces.json usa version 4 ordenado por id y baseFiles conserva SHA de app/preferences.json al reiniciar", async () => {
    const clock = new FakeClock(10_000);
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    await mgr.create({ id: "ws-z", name: "Zeta" });
    await mgr.create({ id: "ws-a", name: "Alfa" });

    let currentPrefs: Record<string, unknown> = { theme: "dark", lang: "es-MX" };
    const assets = new MemoryAssetStore();

    const svc1 = new AppBackupService({
      workspaces: mgr,
      assetsFor: () => assets,
      clock,
      device: { deviceId: "dev-a", deviceName: "Laptop" },
      portablePreferences: () => currentPrefs,
    });

    const state1 = await svc1.buildLocalState();
    const wsJson = JSON.parse(new TextDecoder().decode(state1.files.get("app/workspaces.json")!)) as {
      version: number;
      workspaces: Array<{ id: string }>;
    };
    expect(wsJson.version).toBe(4);
    expect(wsJson.workspaces.map((w) => w.id)).toEqual(["ws-a", "ws-z"]);

    const prefsSha1 = await sha256Hex(state1.files.get("app/preferences.json")!);

    // Simula reinicio de la app (nueva instancia sin prefCache) con reloj avanzado y sin cambios de preferencias
    clock.advance(60_000);
    const svc2 = new AppBackupService({
      workspaces: mgr,
      assetsFor: () => assets,
      clock,
      device: { deviceId: "dev-a", deviceName: "Laptop" },
      portablePreferences: () => currentPrefs,
    });
    const state2 = await svc2.buildLocalState({ baseFiles: state1.files });
    expect(await sha256Hex(state2.files.get("app/preferences.json")!)).toBe(prefsSha1);

    // Si cambia una preferencia, solo esa clave actualiza su updatedAt
    clock.advance(5_000);
    currentPrefs = { theme: "light", lang: "es-MX" };
    const state3 = await svc2.buildLocalState({ baseFiles: state1.files });
    const parsed3 = JSON.parse(new TextDecoder().decode(state3.files.get("app/preferences.json")!)) as {
      entries: Record<string, { value: unknown; updatedAt: number }>;
    };
    expect(parsed3.entries.lang?.updatedAt).toBe(10_000);
    expect(parsed3.entries.theme?.updatedAt).toBe(75_000);
    expect(parsed3.entries.theme?.value).toBe("light");
  });

  it("T-110: syncTo incluye stickies.json al descargar un espacio en otro equipo", async () => {
    const clock = new FakeClock(10_000);
    const dest = makeDest();

    const mgrA = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    await mgrA.create({ id: "ws-1", name: "Post-its" });
    const openA = await mgrA.open("ws-1");
    if (!openA.ok) throw new Error("openA");
    await openA.value.store.transaction(async (tx) => {
      await insertStickies(tx, {
        boards: [{ id: "b1", name: "General", view_mode: "canvas", sort_order: 0, created_at: 10_000, updated_at: 10_000 }],
        groups: [],
        notes: [{
          id: "n1", board_id: "b1", group_id: null, title: "Recordar", body: "Sync stickies",
          color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null,
          sort_order: 0, x: 10, y: 10, width: 200, height: 180, reminder_at: null, created_at: 10_000, updated_at: 10_000,
        }],
      });
    });

    const svcA = new AppBackupService({ workspaces: mgrA, assetsFor: () => new MemoryAssetStore(), clock });
    expect((await svcA.syncTo(dest)).status).toBe("success");

    const mgrB = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const svcB = new AppBackupService({ workspaces: mgrB, assetsFor: () => new MemoryAssetStore(), clock });
    const pull = await svcB.syncTo(dest);
    expect(["success", "unchanged"]).toContain(pull.status);

    const openB = await mgrB.open("ws-1");
    if (!openB.ok) throw new Error("openB");
    const notes = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM sticky_notes");
    expect(notes).toEqual([{ id: "n1", title: "Recordar" }]);
  });
});
