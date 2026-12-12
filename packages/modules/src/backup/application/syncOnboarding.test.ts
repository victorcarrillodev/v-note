import { describe, it, expect, vi } from "vitest";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore, PageService } from "@vnote/modules/content";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import type { BackupDestination, RemoteManifest } from "../domain/destination";
import { LocalFolderDestination, type FolderSyncPort } from "./destinations/localFolderDestination";
import { AppBackupService } from "./appBackupService";
import { MemoryRollbackStore } from "./testSupport/memoryRollbackStore";
import { MemorySyncStateStore } from "./testSupport/memorySyncStateStore";
import { inspectDestination, resolveInitialSync } from "./syncOnboarding";

const enc = new TextEncoder();
const dec = new TextDecoder();

function makeMemoryDest(): {
  dest: LocalFolderDestination;
  disk: Map<string, Uint8Array>;
  writes: string[];
  removes: string[];
} {
  const disk = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const removes: string[] = [];
  const port: FolderSyncPort = {
    label: "Nube Prueba",
    readFile: async (p) => disk.get(p) ?? null,
    writeFile: async (p, b) => {
      writes.push(p);
      disk.set(p, b);
    },
    removeFile: async (p) => {
      removes.push(p);
      disk.delete(p);
    },
    listFiles: async () => [...disk.keys()],
  };
  return { dest: new LocalFolderDestination(port), disk, writes, removes };
}

async function seedWorkspaceEnv(
  clock: FakeClock,
  entries: { id?: string; name: string; pages: { id?: string; title: string }[] }[],
  prefs: Record<string, unknown> = { theme: "bosque" },
  words: string[] = [],
) {
  const storage = new MemoryWorkspaceStorage();
  const mgr = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
  const assetsByLoc = new Map<string, MemoryAssetStore>();
  const assetsFor = (loc: string) => {
    let a = assetsByLoc.get(loc);
    if (!a) {
      a = new MemoryAssetStore();
      assetsByLoc.set(loc, a);
    }
    return a;
  };

  for (const wsSpec of entries) {
    const ws = await mgr.create(wsSpec.id ? { id: wsSpec.id, name: wsSpec.name } : { name: wsSpec.name });
    if (!ws.ok) throw new Error(ws.error.message);
    const opened = await mgr.open(ws.value.id);
    if (!opened.ok) throw new Error(opened.error.message);
    const svc = new PageService(opened.value.store, clock);
    for (const p of wsSpec.pages) {
      const created = await svc.create({ title: p.title });
      if (!created.ok) throw new Error(created.error.message);
    }
  }

  const service = new AppBackupService({
    workspaces: mgr,
    assetsFor: (loc) => assetsFor(loc),
    clock,
    preferences: () => prefs,
    ...(words.length ? { personalDictionary: () => words } : {}),
    device: { deviceId: "dev-local", deviceName: "Equipo Local" },
  });

  return { mgr, storage, assetsFor, service };
}

describe("syncOnboarding (T-047, T-048, T-049)", () => {
  it("T-047: inspectDestination detecta destino vacío sin escribir nada", async () => {
    const { dest, writes } = makeMemoryDest();
    const res = await inspectDestination(dest);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);
    expect(res.value.kind).toBe("empty");
    expect(res.value.info.label).toBe("Nube Prueba");
    expect(writes).toEqual([]);
  });

  it("T-047: inspectDestination detecta UNSUPPORTED_VERSION cuando maxFormatVersion supera la versión soportada", async () => {
    const { dest, disk, writes } = makeMemoryDest();
    const futureManifest: RemoteManifest = {
      version: 4,
      maxFormatVersion: 9,
      updatedAt: 5_000,
      files: { "app/workspaces.json": { sha256: "abc", size: 2 } },
    };
    disk.set("backup-manifest.json", enc.encode(JSON.stringify(futureManifest)));

    const res = await inspectDestination(dest, { supportedFormatVersion: 2 });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);
    expect(res.value.kind).toBe("unsupported_version");
    expect(writes).toEqual([]);
  });

  it("T-047: inspectDestination devuelve has_data con resumen explícito (v4) o inferido desde files (v3)", async () => {
    const { dest, disk } = makeMemoryDest();
    const v3Manifest: RemoteManifest = {
      version: 3,
      updatedAt: 1_234,
      files: {
        "app/workspaces.json": { sha256: "1", size: 10 },
        "workspaces/w1/workspace.json": { sha256: "2", size: 10 },
        "workspaces/w1/data/p1.json": { sha256: "3", size: 10 },
        "workspaces/w1/data/p2.json": { sha256: "4", size: 10 },
        "workspaces/w2/workspace.json": { sha256: "5", size: 10 },
        "workspaces/w2/data/p3.json": { sha256: "6", size: 10 },
      },
    };
    disk.set("backup-manifest.json", enc.encode(JSON.stringify(v3Manifest)));

    const r3 = await inspectDestination(dest);
    expect(r3.ok).toBe(true);
    if (!r3.ok || r3.value.kind !== "has_data") throw new Error("expected has_data");
    expect(r3.value.summary).toEqual({ workspaceCount: 2, pageCount: 3, updatedAt: 1_234 });

    const v4Manifest: RemoteManifest = {
      version: 4,
      maxFormatVersion: 2,
      updatedAt: 9_999,
      deviceName: "Laptop Oficina",
      summary: { workspaceCount: 4, pageCount: 15 },
      files: { "app/workspaces.json": { sha256: "1", size: 10 } },
    };
    disk.set("backup-manifest.json", enc.encode(JSON.stringify(v4Manifest)));

    const r4 = await inspectDestination(dest);
    expect(r4.ok).toBe(true);
    if (!r4.ok || r4.value.kind !== "has_data") throw new Error("expected has_data");
    expect(r4.value.summary).toEqual({
      workspaceCount: 4,
      pageCount: 15,
      updatedAt: 9_999,
      deviceName: "Laptop Oficina",
    });
  });

  it("T-048: resolveInitialSync('pull_replace') crea rollback local, descarga todo, reemplaza espacios y preferencias y guarda SyncStateStore", async () => {
    const remoteClock = new FakeClock(1_000);
    const remoteEnv = await seedWorkspaceEnv(
      remoteClock,
      [{ id: "ws-remote", name: "Remoto", pages: [{ title: "Nota Remota" }] }],
      { theme: "ambar", lang: "en" },
    );
    const { dest } = makeMemoryDest();
    await remoteEnv.service.syncTo(dest);

    const localClock = new FakeClock(2_000);
    const localEnv = await seedWorkspaceEnv(
      localClock,
      [{ id: "ws-local-only", name: "Solo Local", pages: [{ title: "Nota Local" }] }],
      { theme: "bosque" },
    );
    const rollbackStore = new MemoryRollbackStore();
    const syncStateStore = new MemorySyncStateStore();
    const appliedPrefs: Record<string, unknown>[] = [];

    const res = await resolveInitialSync(
      {
        dest,
        service: localEnv.service,
        workspaces: localEnv.mgr,
        assetsFor: localEnv.assetsFor,
        rollbackStore,
        syncStateStore,
        clock: localClock,
        device: { deviceId: "dev-local", deviceName: "Equipo Local" },
        destinationFingerprint: "folder:nube",
        onPreferencesApplied: (p) => {
          appliedPrefs.push(p);
        },
      },
      "pull_replace",
    );

    expect(res.ok).toBe(true);
    if (!res.ok || res.value.strategy !== "pull_replace") throw new Error("expected pull_replace");
    expect(res.value.rollback.reason).toBe("initial-pull-replace");

    const latestRb = await rollbackStore.latest();
    expect(latestRb?.id).toBe(res.value.rollback.id);

    const wsList = await localEnv.mgr.list();
    expect(wsList.ok).toBe(true);
    if (wsList.ok) {
      expect(wsList.value.map((w) => w.id)).toEqual(["ws-remote"]);
    }
    expect(appliedPrefs).toEqual([{ theme: "ambar", lang: "en" }]);

    const savedState = await syncStateStore.load();
    expect(savedState?.destinationFingerprint).toBe("folder:nube");
    expect(savedState?.baseManifest).not.toBeNull();
    expect(savedState?.lastSyncAt).toBe(2_000);
  });

  it("T-049: resolveInitialSync('merge') fusiona espacios locales y remotos con base null, sube resultado y guarda SyncStateStore", async () => {
    const remoteClock = new FakeClock(1_000);
    const remoteEnv = await seedWorkspaceEnv(
      remoteClock,
      [{ id: "ws-remote", name: "Trabajo", pages: [{ title: "Página Remota" }] }],
      { theme: "ambar" },
    );
    const { dest, disk } = makeMemoryDest();
    const remoteState = await remoteEnv.service.buildLocalState();
    const remoteMan = await remoteEnv.service.buildManifestV4(remoteState.files, null, {
      nowMs: 1_000,
      revision: "rev-remote-1",
      summary: remoteState.summary,
    });
    await dest.applyChanges({
      put: [...remoteState.files].map(([path, bytes]) => ({
        path,
        bytes,
        sha256: remoteMan.files[path]!.sha256,
        size: bytes.byteLength,
      })),
      remove: [],
      nextManifest: remoteMan,
    });

    const localClock = new FakeClock(3_000);
    const localEnv = await seedWorkspaceEnv(
      localClock,
      [{ id: "ws-local", name: "Personal", pages: [{ title: "Página Local" }] }],
      { font: "serif" },
    );
    const rollbackStore = new MemoryRollbackStore();
    const syncStateStore = new MemorySyncStateStore();

    const res = await resolveInitialSync(
      {
        dest,
        service: localEnv.service,
        workspaces: localEnv.mgr,
        assetsFor: localEnv.assetsFor,
        rollbackStore,
        syncStateStore,
        clock: localClock,
        device: { deviceId: "dev-local", deviceName: "Equipo Local" },
      },
      "merge",
    );

    expect(res.ok).toBe(true);
    if (!res.ok || res.value.strategy !== "merge") throw new Error("expected merge");

    const wsList = await localEnv.mgr.list();
    expect(wsList.ok).toBe(true);
    if (wsList.ok) {
      expect(wsList.value.map((w) => w.id).sort()).toEqual(["ws-local", "ws-remote"]);
    }

    const remoteAppWs = JSON.parse(dec.decode(disk.get("app/workspaces.json")!)) as { workspaces: { id: string }[] };
    expect(remoteAppWs.workspaces.map((w) => w.id).sort()).toEqual(["ws-local", "ws-remote"]);

    const savedState = await syncStateStore.load();
    expect(savedState?.baseManifest?.version).toBe(4);
    expect(savedState?.lastSyncAt).toBe(3_000);
  });

  it("T-049: resolveInitialSync('push_overwrite') reemplaza el contenido remoto con el local y guarda baseManifest", async () => {
    const remoteClock = new FakeClock(1_000);
    const remoteEnv = await seedWorkspaceEnv(
      remoteClock,
      [{ id: "ws-old-remote", name: "Viejo Remoto", pages: [{ title: "Obsoleta" }] }],
    );
    const { dest, disk } = makeMemoryDest();
    await remoteEnv.service.syncTo(dest);

    const localClock = new FakeClock(4_000);
    const localEnv = await seedWorkspaceEnv(
      localClock,
      [{ id: "ws-new-local", name: "Nuevo Local", pages: [{ title: "Actual" }] }],
    );
    const rollbackStore = new MemoryRollbackStore();
    const syncStateStore = new MemorySyncStateStore();

    const res = await resolveInitialSync(
      {
        dest,
        service: localEnv.service,
        workspaces: localEnv.mgr,
        assetsFor: localEnv.assetsFor,
        rollbackStore,
        syncStateStore,
        clock: localClock,
        device: { deviceId: "dev-local", deviceName: "Equipo Local" },
      },
      "push_overwrite",
    );

    expect(res.ok).toBe(true);
    if (!res.ok || res.value.strategy !== "push_overwrite") throw new Error("expected push_overwrite");

    expect(disk.has("workspaces/ws-old-remote/workspace.json")).toBe(false);
    expect(disk.has("workspaces/ws-new-local/workspace.json")).toBe(true);

    const savedState = await syncStateStore.load();
    expect(savedState?.baseManifest?.files["workspaces/ws-new-local/workspace.json"]).toBeDefined();
    expect(savedState?.baseManifest?.files["workspaces/ws-old-remote/workspace.json"]).toBeUndefined();
  });

  it("T-049: resolveInitialSync('start_fresh') no escribe nada en local ni en remoto y devuelve status paused", async () => {
    const { dest, writes, removes } = makeMemoryDest();
    const localClock = new FakeClock(1_000);
    const localEnv = await seedWorkspaceEnv(localClock, [{ id: "w1", name: "Local", pages: [{ title: "A" }] }]);
    const rollbackStore = new MemoryRollbackStore();
    const syncStateStore = new MemorySyncStateStore();
    const saveSpy = vi.spyOn(syncStateStore, "save");

    const res = await resolveInitialSync(
      {
        dest: dest as BackupDestination,
        service: localEnv.service,
        workspaces: localEnv.mgr,
        assetsFor: localEnv.assetsFor,
        rollbackStore,
        syncStateStore,
        clock: localClock,
        device: { deviceId: "dev-local", deviceName: "Equipo Local" },
      },
      "start_fresh",
    );

    expect(res.ok).toBe(true);
    if (!res.ok || res.value.strategy !== "start_fresh") throw new Error("expected start_fresh");
    expect(res.value.status).toBe("paused");
    expect(writes).toEqual([]);
    expect(removes).toEqual([]);
    expect(await rollbackStore.latest()).toBeNull();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("diccionario personal: pull_replace entrega al callback las palabras del destino", async () => {
    const remoteClock = new FakeClock(1_000);
    const remoteEnv = await seedWorkspaceEnv(remoteClock, [{ id: "ws-remote", name: "Remoto", pages: [{ title: "N" }] }], { theme: "ambar" }, ["vite", "tauri"]);
    const { dest } = makeMemoryDest();
    await remoteEnv.service.syncTo(dest);

    const localClock = new FakeClock(2_000);
    const localEnv = await seedWorkspaceEnv(localClock, [{ id: "ws-local", name: "Local", pages: [{ title: "L" }] }]);
    let applied: string[] | null = null;
    const res = await resolveInitialSync(
      {
        dest, service: localEnv.service, workspaces: localEnv.mgr, assetsFor: localEnv.assetsFor,
        rollbackStore: new MemoryRollbackStore(), syncStateStore: new MemorySyncStateStore(), clock: localClock,
        device: { deviceId: "dev-local", deviceName: "Equipo Local" }, destinationFingerprint: "folder:nube",
        onPersonalDictionaryApplied: (w) => { applied = w; },
      },
      "pull_replace",
    );
    expect(res.ok).toBe(true);
    expect(applied).toEqual(["tauri", "vite"]);
  });

  it("diccionario personal: merge une las palabras locales y remotas", async () => {
    const remoteClock = new FakeClock(1_000);
    const remoteEnv = await seedWorkspaceEnv(remoteClock, [{ id: "ws-remote", name: "Remoto", pages: [{ title: "N" }] }], { theme: "ambar" }, ["vite"]);
    const { dest, disk } = makeMemoryDest();
    await remoteEnv.service.syncTo(dest);

    const localClock = new FakeClock(2_000);
    const localEnv = await seedWorkspaceEnv(localClock, [{ id: "ws-local", name: "Local", pages: [{ title: "L" }] }], { theme: "bosque" }, ["tauri"]);
    let applied: string[] | null = null;
    const res = await resolveInitialSync(
      {
        dest, service: localEnv.service, workspaces: localEnv.mgr, assetsFor: localEnv.assetsFor,
        rollbackStore: new MemoryRollbackStore(), syncStateStore: new MemorySyncStateStore(), clock: localClock,
        device: { deviceId: "dev-local", deviceName: "Equipo Local" }, destinationFingerprint: "folder:nube",
        onPersonalDictionaryApplied: (w) => { applied = w; },
      },
      "merge",
    );
    expect(res.ok).toBe(true);
    expect(applied).toEqual(["tauri", "vite"]);
    expect(dec.decode(disk.get("app/personal-dictionary.txt"))).toBe("tauri\nvite\n");
  });
});
