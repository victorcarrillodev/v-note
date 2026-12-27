import { PersonalDictionary, createWorkspaceDictionaryStore } from "@vnote/modules/spellcheck";
import { MemoryPersonalStore } from "@vnote/modules/spellcheck/testing";
import { describe, it, expect, vi } from "vitest";
import { FakeClock, ok, err } from "@vnote/shared";
import {
  DocStore,
  MemoryAssetStore,
  PageService,
  PagesRepo,
  fromYjs,
} from "@vnote/modules/content";
import { appendTextUpdate, para, updateFor } from "@vnote/modules/content/testing/builders";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import {
  sha256Hex,
  type BackupDestination,
  type RemoteManifest,
  type RemoteRevision,
  type Tombstone,
} from "../domain/destination";
import { mergeTombstones } from "../domain/tombstones";
import { AppBackupService } from "./appBackupService";
import {
  applyDeferredPage,
  applyRemoteSync,
  type ActiveEditorGuard,
  type ApplyRemoteSyncResult,
} from "./applyRemoteSync";
import {
  exportManualSnapshot,
  importManualSnapshot,
  listRemoteRevisions,
  restoreFromRevision,
} from "./revisionRestore";
import { inspectDestination, resolveInitialSync } from "./syncOnboarding";
import { MemoryRollbackStore } from "./testSupport/memoryRollbackStore";
import { MemorySyncStateStore } from "./testSupport/memorySyncStateStore";
import { UnifiedBackupController } from "./unifiedBackupController";

const enc = new TextEncoder();
const dec = new TextDecoder();

type StoredRevision = {
  id: string;
  createdAt: number;
  label: string;
  deviceName?: string;
  manifest: RemoteManifest;
  files: Map<string, Uint8Array>;
};

function createSharedCloudDestination() {
  const files = new Map<string, Uint8Array>();
  let manifest: RemoteManifest | null = null;
  let revSeq = 0;
  const revisions: StoredRevision[] = [];
  let failNextApplyWithRefConflict = false;
  const applyCalls: { expectedRevision: string | null | undefined; put: number; remove: number }[] = [];

  const cloneMap = (src: Map<string, Uint8Array>): Map<string, Uint8Array> => {
    const out = new Map<string, Uint8Array>();
    for (const [k, v] of src) out.set(k, new Uint8Array(v));
    return out;
  };

  const dest: BackupDestination & {
    files: Map<string, Uint8Array>;
    applyCalls: typeof applyCalls;
    getManifest: () => RemoteManifest | null;
    setRemoteManifestRaw: (m: RemoteManifest | null, extraFiles?: Record<string, Uint8Array>) => void;
    failNextApplyWithConflict: () => void;
  } = {
    kind: "github",
    files,
    applyCalls,
    getManifest: () => manifest,
    setRemoteManifestRaw(m, extraFiles) {
      manifest = m;
      if (extraFiles) {
        for (const [p, b] of Object.entries(extraFiles)) files.set(p, new Uint8Array(b));
      }
    },
    failNextApplyWithConflict() {
      failNextApplyWithRefConflict = true;
    },
    async checkConnection() {
      return ok({ kind: "github", label: "vic/vnote-sync", writable: true });
    },
    async readManifest() {
      return ok(manifest ? (JSON.parse(JSON.stringify(manifest)) as RemoteManifest) : null);
    },
    async downloadFiles(paths) {
      const out = new Map<string, Uint8Array>();
      for (const p of paths) {
        const b = files.get(p);
        if (b) out.set(p, new Uint8Array(b));
      }
      return ok(out);
    },
    async downloadAll() {
      return ok(cloneMap(files));
    },
    async applyChanges(ops) {
      applyCalls.push({
        expectedRevision: ops.expectedRevision,
        put: ops.put.length,
        remove: ops.remove.length,
      });
      if (failNextApplyWithRefConflict) {
        failNextApplyWithRefConflict = false;
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió", retryable: true });
      }
      const currentRev = manifest?.revision ?? null;
      if (ops.expectedRevision !== undefined && ops.expectedRevision !== currentRev) {
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió", retryable: true });
      }

      for (const f of ops.put) files.set(f.path, new Uint8Array(f.bytes));
      for (const p of ops.remove) files.delete(p);

      const nextRev = `rev-${++revSeq}`;
      manifest = {
        ...(JSON.parse(JSON.stringify(ops.nextManifest)) as RemoteManifest),
        revision: nextRev,
      };
      revisions.unshift({
        id: nextRev,
        createdAt: manifest.updatedAt,
        label: `Respaldo ${nextRev}`,
        ...(manifest.deviceName ? { deviceName: manifest.deviceName } : {}),
        manifest: JSON.parse(JSON.stringify(manifest)) as RemoteManifest,
        files: cloneMap(files),
      });

      return ok({
        manifest,
        uploaded: ops.put.length,
        updated: 0,
        removed: ops.remove.length,
      });
    },
    async listRevisions(opts) {
      const limit = opts?.limit ?? 30;
      const list: RemoteRevision[] = revisions.slice(0, limit).map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        label: r.label,
        ...(r.deviceName ? { deviceName: r.deviceName } : {}),
      }));
      return ok(list);
    },
    async downloadRevision(revisionId) {
      const found = revisions.find((r) => r.id === revisionId);
      if (!found) return err({ kind: "INVALID", message: "Revisión no encontrada", retryable: false });
      return ok(cloneMap(found.files));
    },
  };

  return dest;
}

async function createDevice(opts: {
  deviceId: string;
  deviceName: string;
  dest: BackupDestination;
  startMs?: number;
  initialPrefs?: Record<string, unknown>;
}) {
  const clock = new FakeClock(opts.startMs ?? 10_000);
  const storage = new MemoryWorkspaceStorage();
  const mgr = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
  const assetsByLoc = new Map<string, MemoryAssetStore>();
  const assetsFor = (location: string) => {
    let a = assetsByLoc.get(location);
    if (!a) {
      a = new MemoryAssetStore();
      assetsByLoc.set(location, a);
    }
    return a;
  };

  const dictionary = new PersonalDictionary(new MemoryPersonalStore());
  let prefs: Record<string, unknown> = { ...(opts.initialPrefs ?? {}) };
  let activeWorkspaceId: string | null = null;
  let editorGuard: ActiveEditorGuard | undefined;
  let lastApplyResult: ApplyRemoteSyncResult | null = null;

  const syncState = new MemorySyncStateStore({
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    destinationFingerprint: "github:vic/vnote-sync",
    baseManifest: null,
    tombstones: [],
    pendingConflicts: [],
    lastSyncAt: null,
  });
  const rollbackStore = new MemoryRollbackStore();

  const recordTombstone = async (t: Tombstone) => {
    const cur = (await syncState.load())!;
    await syncState.save({
      ...cur,
      tombstones: mergeTombstones(cur.tombstones, [t], clock.now()),
    });
  };

  mgr.onDelete(async ({ workspaceId, deletedAt }) => {
    await recordTombstone({
      kind: "workspace",
      id: workspaceId,
      deletedAt,
      deviceId: opts.deviceId,
    });
  });

  const service = new AppBackupService({
    workspaces: mgr,
    assetsFor,
    clock,
    device: { deviceId: opts.deviceId, deviceName: opts.deviceName },
    portablePreferences: () => prefs,
    personalDictionary: () => dictionary.backupEntries(),
  });

  const controller = new UnifiedBackupController({
    service,
    destination: async () => ok(opts.dest),
    clock,
    pollIntervalMs: null,
    bidirectional: {
      syncState,
      buildLocalState: (o) => service.buildLocalState(o),
      buildManifestV4: (f, p, o) => service.buildManifestV4(f, p, o),
      applyRemote: async (plan) => {
        const res = await applyRemoteSync(
          {
            workspaces: mgr,
            assetsFor,
            activeWorkspaceId,
            ...(editorGuard ? { editorGuard } : {}),
            onPreferencesApplied: (next) => {
              prefs = { ...prefs, ...next };
            },
            onPersonalDictionaryApplied: (words) => dictionary.replaceAll(words),
          },
          plan,
        );
        if (!res.ok) throw new Error(res.error.message);
        lastApplyResult = res.value;
        return res.value;
      },
    },
  });

  return {
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    dictionary,
    clock,
    mgr,
    assetsFor,
    syncState,
    rollbackStore,
    service,
    controller,
    getPrefs: () => prefs,
    setPrefs: (next: Record<string, unknown>) => {
      prefs = { ...prefs, ...next };
    },
    setActiveWorkspaceId: (id: string | null) => {
      activeWorkspaceId = id;
    },
    setEditorGuard: (guard: ActiveEditorGuard | undefined) => {
      editorGuard = guard;
    },
    getLastApplyResult: () => lastApplyResult,
    recordPageTombstone: async (workspaceId: string, pageId: string) => {
      const opened = await mgr.open(workspaceId);
      if (!opened.ok) throw new Error(opened.error.message);
      await opened.value.store.transaction(async (tx) => {
        await tx.exec("UPDATE pages SET parent_id = NULL WHERE parent_id = ?", [pageId]);
        await tx.exec("DELETE FROM page_text WHERE page_id = ?", [pageId]);
        await tx.exec("DELETE FROM pages WHERE id = ?", [pageId]);
      });
      await recordTombstone({
        kind: "page",
        id: pageId,
        workspaceId,
        deletedAt: clock.now(),
        deviceId: opts.deviceId,
      });
    },
  };
}

describe("twoDeviceSync integration (T-057, T-058, T-059)", () => {
  it("T-057: onboarding pull_replace, merge con otro equipo y propagación bidireccional de contenido y preferencias", async () => {
    const cloud = createSharedCloudDestination();
    const devA = await createDevice({
      deviceId: "dev-a",
      deviceName: "Laptop A",
      dest: cloud,
      startMs: 10_000,
      initialPrefs: { theme: "bosque", lang: "es" },
    });

    // Equipo A crea espacio + páginas + etiquetas + theme: "bosque" y sincroniza
    const wsA = await devA.mgr.create({ id: "ws-study", name: "Estudio" });
    if (!wsA.ok) throw new Error(wsA.error.message);
    const openA = await devA.mgr.open("ws-study");
    if (!openA.ok) throw new Error(openA.error.message);
    const pageSvcA = new PageService(openA.value.store, devA.clock);
    const p1 = await pageSvcA.create({ title: "Sistemas Operativos" });
    if (!p1.ok) throw new Error(p1.error.message);
    await pageSvcA.saveUpdate(p1.value.id, updateFor([para("Planificación de procesos")]));
    await openA.value.store.exec("INSERT INTO tags(id, name, color, created_at) VALUES ('t1', 'Universidad', 'green', 10000)");
    await openA.value.store.exec("INSERT INTO page_tags(page_id, tag_id) VALUES (?, 't1')", [p1.value.id]);

    const syncA1 = await devA.controller.runBidirectionalSync();
    expect(syncA1.status).toBe("success");

    // Equipo B limpio inspecciona destino (CL-1) y resuelve con pull_replace
    const devB = await createDevice({
      deviceId: "dev-b",
      deviceName: "Desktop B",
      dest: cloud,
      startMs: 12_000,
    });
    const insp = await inspectDestination(cloud);
    expect(insp.ok).toBe(true);
    if (!insp.ok || insp.value.kind !== "has_data") throw new Error("expected has_data");
    expect(insp.value.summary.workspaceCount).toBe(1);
    expect(insp.value.summary.pageCount).toBe(1);

    const pullRes = await resolveInitialSync(
      {
        dest: cloud,
        service: devB.service,
        workspaces: devB.mgr,
        assetsFor: devB.assetsFor,
        rollbackStore: devB.rollbackStore,
        syncStateStore: devB.syncState,
        clock: devB.clock,
        device: { deviceId: devB.deviceId, deviceName: devB.deviceName },
        onPreferencesApplied: (next) => devB.setPrefs(next),
      },
      "pull_replace",
    );
    expect(pullRes.ok).toBe(true);

    const listB = await devB.mgr.list();
    expect(listB.ok && listB.value.map((w) => w.id)).toEqual(["ws-study"]);
    expect(devB.getPrefs().theme).toBe("bosque");
    const openB = await devB.mgr.open("ws-study");
    if (!openB.ok) throw new Error(openB.error.message);
    const loadedB = await new PagesRepo(openB.value.store, devB.clock).get(p1.value.id);
    expect(loadedB.ok && loadedB.value?.title).toBe("Sistemas Operativos");
    const tagsB = await openB.value.store.query<{ name: string }>("SELECT name FROM tags");
    expect(tagsB.map((t) => t.name)).toEqual(["Universidad"]);

    // Equipo C con datos locales resuelve con merge (CL-2) sin perder nada
    const devC = await createDevice({
      deviceId: "dev-c",
      deviceName: "Tablet C",
      dest: cloud,
      startMs: 13_000,
      initialPrefs: { font: "mono" },
    });
    const wsC = await devC.mgr.create({ id: "ws-tablet", name: "Notas C" });
    if (!wsC.ok) throw new Error(wsC.error.message);
    const openC = await devC.mgr.open("ws-tablet");
    if (!openC.ok) throw new Error(openC.error.message);
    await new PageService(openC.value.store, devC.clock).create({ title: "Bocetos C" });

    const mergeRes = await resolveInitialSync(
      {
        dest: cloud,
        service: devC.service,
        workspaces: devC.mgr,
        assetsFor: devC.assetsFor,
        rollbackStore: devC.rollbackStore,
        syncStateStore: devC.syncState,
        clock: devC.clock,
        device: { deviceId: devC.deviceId, deviceName: devC.deviceName },
        onPreferencesApplied: (next) => devC.setPrefs(next),
      },
      "merge",
    );
    expect(mergeRes.ok).toBe(true);
    const listC = await devC.mgr.list();
    expect(listC.ok && listC.value.map((w) => w.id).sort()).toEqual(["ws-study", "ws-tablet"]);

    // Cambios posteriores en páginas y theme/lang en A llegan a B (CL-16)
    devA.clock.advance(5_000);
    const docA = await new DocStore(openA.value.store, devA.clock).loadIn(openA.value.store, p1.value.id);
    await pageSvcA.saveUpdate(p1.value.id, appendTextUpdate(docA, " + memoria virtual"));
    devA.setPrefs({ theme: "ambar", lang: "en" });
    expect((await devA.controller.runBidirectionalSync()).status).toBe("success");

    devB.clock.advance(5_000);
    await devB.controller.runBidirectionalSync();
    const blocksB = fromYjs((await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id)).getXmlFragment("doc"));
    expect(JSON.stringify(blocksB)).toContain("memoria virtual");
    expect(devB.getPrefs().theme).toBe("ambar");
    expect(devB.getPrefs().lang).toBe("en");

    devA.controller.dispose();
    devB.controller.dispose();
    devC.controller.dispose();
  });

  it("T-058: conflictos offline con relojes desfasados, guardia de edición activa y reintento ante REF_CONFLICT", async () => {
    const cloud = createSharedCloudDestination();
    const devA = await createDevice({ deviceId: "dev-a", deviceName: "Laptop A", dest: cloud, startMs: 10_000 });
    const devB = await createDevice({ deviceId: "dev-b", deviceName: "Desktop B", dest: cloud, startMs: 10_000 });

    const wsA = await devA.mgr.create({ id: "ws-1", name: "Común" });
    if (!wsA.ok) throw new Error(wsA.error.message);
    const openA = await devA.mgr.open("ws-1");
    if (!openA.ok) throw new Error(openA.error.message);
    const pageSvcA = new PageService(openA.value.store, devA.clock);
    const p1 = await pageSvcA.create({ title: "Arquitectura" });
    if (!p1.ok) throw new Error(p1.error.message);
    await pageSvcA.saveUpdate(p1.value.id, updateFor([para("Base compartida")]));

    await devA.controller.runBidirectionalSync();
    await devB.controller.runBidirectionalSync();

    // 1. Edición offline concurrente con relojes desfasados (CL-3, CL-4)
    devA.clock.set(20_000);
    await pageSvcA.saveUpdate(p1.value.id, updateFor([para("Versión offline de A")]));
    await devA.controller.runBidirectionalSync();

    const openB = await devB.mgr.open("ws-1");
    if (!openB.ok) throw new Error(openB.error.message);
    const pageSvcB = new PageService(openB.value.store, devB.clock);
    devB.clock.set(25_000); // Reloj B adelantado gana en la página principal; versión de A pasa a copia de conflicto
    await pageSvcB.saveUpdate(p1.value.id, updateFor([para("Versión offline de B")]));

    const bConflictSync = await devB.controller.runBidirectionalSync();
    expect(bConflictSync.status).toBe("success");
    expect(devB.controller.status().state).toBe("conflict");
    expect(devB.controller.status().pendingConflicts).toHaveLength(1);

    const pagesInB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages ORDER BY id");
    expect(pagesInB).toHaveLength(2);
    expect(pagesInB.some((p) => p.title.includes("(conflicto -"))).toBe(true);

    // Equipo A recibe también la copia de conflicto y la versión ganadora sin perder contenido
    await devA.controller.runBidirectionalSync();
    const pagesInA = await openA.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages ORDER BY id");
    expect(pagesInA).toHaveLength(2);

    // 2. Guardia de edición activa (CL-5)
    devA.clock.set(40_000);
    const docA2 = await new DocStore(openA.value.store, devA.clock).loadIn(openA.value.store, p1.value.id);
    await pageSvcA.saveUpdate(p1.value.id, appendTextUpdate(docA2, " — Edición nueva en A mientras B edita"));
    await devA.controller.runBidirectionalSync();

    devB.setEditorGuard({
      isPageActivelyEdited: (wsId, pageId) => wsId === "ws-1" && pageId === p1.value.id,
      hasUnsavedEdits: () => true,
    });
    await devB.controller.runBidirectionalSync();
    const deferred = devB.getLastApplyResult()?.deferredPages ?? [];
    expect(deferred).toHaveLength(1);
    expect(deferred[0]!.pageId).toBe(p1.value.id);
    // B no fue sobrescrito aún
    const blocksBeforeDefer = fromYjs((await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id)).getXmlFragment("doc"));
    expect(JSON.stringify(blocksBeforeDefer)).not.toContain("Edición nueva en A mientras B edita");

    // Al cerrar el editor activo, se aplica la página diferida
    devB.setEditorGuard(undefined);
    const applyDef = await applyDeferredPage({ workspaces: devB.mgr, assetsFor: devB.assetsFor }, deferred[0]!);
    expect(applyDef.ok).toBe(true);
    const blocksAfterDefer = fromYjs((await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id)).getXmlFragment("doc"));
    expect(JSON.stringify(blocksAfterDefer)).toContain("Edición nueva en A mientras B edita");

    // 3. REF_CONFLICT en subida concurrente se reintenta y fusiona sin pisar al otro equipo (CL-9)
    await devB.controller.runBidirectionalSync();
    await devA.controller.runBidirectionalSync();

    devA.clock.set(50_000);
    const pAOnly = await pageSvcA.create({ title: "Página exclusiva A" });
    if (!pAOnly.ok) throw new Error(pAOnly.error.message);
    await devA.controller.runBidirectionalSync();

    devB.clock.set(55_000);
    const pBOnly = await pageSvcB.create({ title: "Página exclusiva B" });
    if (!pBOnly.ok) throw new Error(pBOnly.error.message);

    // Simulamos conflicto de referencia en el primer intento de B
    cloud.failNextApplyWithConflict();
    const retryRes = await devB.controller.runBidirectionalSync();
    expect(retryRes.status).toBe("success");
    await devA.controller.runBidirectionalSync();

    const finalA = await openA.value.store.query<{ title: string }>("SELECT title FROM pages");
    const finalB = await openB.value.store.query<{ title: string }>("SELECT title FROM pages");
    expect(finalA.map((p) => p.title)).toContain("Página exclusiva A");
    expect(finalA.map((p) => p.title)).toContain("Página exclusiva B");
    expect(finalB.map((p) => p.title)).toContain("Página exclusiva A");
    expect(finalB.map((p) => p.title)).toContain("Página exclusiva B");

    devA.controller.dispose();
    devB.controller.dispose();
  });

  it("T-059: lápidas (CL-6/7/8), versión futura (CL-11), archivo corrupto (CL-12), historial y snapshot manual (CL-14/15)", async () => {
    const cloud = createSharedCloudDestination();
    const devA = await createDevice({ deviceId: "dev-a", deviceName: "Laptop A", dest: cloud, startMs: 10_000 });
    const devB = await createDevice({ deviceId: "dev-b", deviceName: "Desktop B", dest: cloud, startMs: 10_000 });

    const ws1 = await devA.mgr.create({ id: "ws-1", name: "Principal" });
    const ws2 = await devA.mgr.create({ id: "ws-2", name: "Secundario" });
    if (!ws1.ok || !ws2.ok) throw new Error("create ws");

    const openA1 = await devA.mgr.open("ws-1");
    if (!openA1.ok) throw new Error("open ws-1");
    const pageSvcA1 = new PageService(openA1.value.store, devA.clock);
    const pClean = await pageSvcA1.create({ title: "Para borrar limpio" });
    const pOffline = await pageSvcA1.create({ title: "Editada offline en B" });
    const pKeep = await pageSvcA1.create({ title: "Se conserva" });
    if (!pClean.ok || !pOffline.ok || !pKeep.ok) throw new Error("create pages");

    await devA.controller.runBidirectionalSync();
    await devB.controller.runBidirectionalSync();

    // CL-6 y CL-7: A borra pClean y pOffline; B edita pOffline offline
    devA.clock.set(20_000);
    await devA.recordPageTombstone("ws-1", pClean.value.id);
    await devA.recordPageTombstone("ws-1", pOffline.value.id);
    await devA.controller.runBidirectionalSync();

    const openB1 = await devB.mgr.open("ws-1");
    if (!openB1.ok) throw new Error("open B ws-1");
    devB.clock.set(25_000);
    await new PageService(openB1.value.store, devB.clock).saveUpdate(
      pOffline.value.id,
      updateFor([para("Trabajo offline rescatado")]),
    );
    await devB.controller.runBidirectionalSync();

    const pagesB1 = await openB1.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages");
    // pClean desapareció sin resucitar
    expect(pagesB1.some((p) => p.id === pClean.value.id)).toBe(false);
    // pOffline se preservó como copia de conflicto
    expect(pagesB1.some((p) => p.title.includes("(conflicto -"))).toBe(true);
    expect(pagesB1.some((p) => p.id === pKeep.value.id)).toBe(true);

    // A tampoco resucita pClean tras sincronizar
    await devA.controller.runBidirectionalSync();
    const pagesA1 = await openA1.value.store.query<{ id: string }>("SELECT id FROM pages");
    expect(pagesA1.some((p) => p.id === pClean.value.id)).toBe(false);

    // CL-8: A elimina ws-2 mientras es el espacio activo en B -> activeWorkspaceDeleted: true
    devA.clock.set(30_000);
    await devA.mgr.delete("ws-2", { typedName: "Secundario" });
    await devA.controller.runBidirectionalSync();

    devB.setActiveWorkspaceId("ws-2");
    await devB.controller.runBidirectionalSync();
    expect(devB.getLastApplyResult()?.activeWorkspaceDeleted).toBe(true);
    const listBAfterDel = await devB.mgr.list();
    expect(listBAfterDel.ok && listBAfterDel.value.map((w) => w.id)).toEqual(["ws-1"]);
    devB.setActiveWorkspaceId(null);

    // CL-14 y CL-15: historial de versiones con rollback + snapshot manual sin desconectar destino
    const revs = await listRemoteRevisions(cloud);
    expect(revs.ok && revs.value.length).toBeGreaterThanOrEqual(2);
    const oldestRev = revs.ok ? revs.value[revs.value.length - 1]! : null;
    expect(oldestRev).not.toBeNull();

    const exported = await exportManualSnapshot({
      buildCurrentSnapshot: () => devB.service.buildSnapshot(),
      formatVersion: 2,
      clock: devB.clock,
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) throw new Error(exported.error.message);

    const revRestore = await restoreFromRevision({
      dest: cloud,
      revisionId: oldestRev!.id,
      rollbackStore: devB.rollbackStore,
      buildCurrentSnapshot: () => devB.service.buildSnapshot(),
      applySnapshot: async (files) => {
        const res = await applyRemoteSync(
          { workspaces: devB.mgr, assetsFor: devB.assetsFor, onPreferencesApplied: (p) => devB.setPrefs(p) },
          {
            toApplyLocally: files,
            toDeleteLocally: [],
            toUpload: new Map(),
            toRemoveRemotely: [],
            mergedTombstones: [],
            conflicts: [],
            warnings: [],
          },
        );
        return res;
      },
      clock: devB.clock,
      propagateToRemote: false,
    });
    expect(revRestore.ok).toBe(true);
    if (revRestore.ok) expect(revRestore.value.rollback.reason).toBe("revision-restore");

    devB.clock.advance(1_000);
    const imported = await importManualSnapshot({
      bytes: exported.value.bytes,
      rollbackStore: devB.rollbackStore,
      buildCurrentSnapshot: () => devB.service.buildSnapshot(),
      applySnapshot: async (files) => {
        const res = await applyRemoteSync(
          { workspaces: devB.mgr, assetsFor: devB.assetsFor, onPreferencesApplied: (p) => devB.setPrefs(p) },
          {
            toApplyLocally: files,
            toDeleteLocally: [],
            toUpload: new Map(),
            toRemoveRemotely: [],
            mergedTombstones: [],
            conflicts: [],
            warnings: [],
          },
        );
        return res;
      },
      clock: devB.clock,
      maxSupportedFormatVersion: 2,
    });
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.value.rollback.reason).toBe("manual-snapshot-import");
    expect((await devB.syncState.load())?.destinationFingerprint).toBe("github:vic/vnote-sync");

    // CL-12: archivo remoto corrupto genera warning y no daña SQLite
    const curMan = cloud.getManifest()!;
    const corruptBytes = enc.encode("{json-roto");
    const corruptSha = await sha256Hex(corruptBytes);
    cloud.setRemoteManifestRaw(
      {
        ...curMan,
        revision: "rev-corrupt",
        updatedAt: 40_000,
        files: {
          ...curMan.files,
          "workspaces/ws-1/data/p-corrupt.json": { sha256: corruptSha, size: corruptBytes.byteLength },
        },
      },
      { "workspaces/ws-1/data/p-corrupt.json": corruptBytes },
    );
    await devB.controller.runBidirectionalSync();
    expect(devB.controller.status().warnings?.some((w) => w.kind === "CORRUPT_REMOTE_FILE" && w.path.endsWith("p-corrupt.json"))).toBe(true);
    const stillValid = await openB1.value.store.query<{ id: string }>("SELECT id FROM pages WHERE id = ?", [pKeep.value.id]);
    expect(stillValid).toHaveLength(1);

    // CL-11: maxFormatVersion superior pausa en paused_version sin sobrescribir remoto
    const applySpy = vi.spyOn(cloud, "applyChanges");
    cloud.setRemoteManifestRaw({
      ...cloud.getManifest()!,
      revision: "rev-future",
      maxFormatVersion: 99,
      updatedAt: 50_000,
    });
    const futureSync = await devB.controller.runBidirectionalSync();
    expect(futureSync.status).toBe("failed");
    expect(devB.controller.status().state).toBe("paused_version");
    expect(applySpy).not.toHaveBeenCalled();

    // Evita warning de variable no usada en dec
    expect(dec.decode(enc.encode("ok"))).toBe("ok");

    devA.controller.dispose();
    devB.controller.dispose();
  });

  it("T-060: el diccionario personal viaja entre dos equipos: unión al conectar y propagación en cada sincronización", async () => {
    const cloud = createSharedCloudDestination();
    const devA = await createDevice({ deviceId: "dev-a", deviceName: "Laptop A", dest: cloud, startMs: 10_000 });
    const ws = await devA.mgr.create({ id: "ws-d", name: "Diccionario" });
    if (!ws.ok) throw new Error(ws.error.message);
    await devA.dictionary.add("alfa");
    expect((await devA.controller.runBidirectionalSync()).status).toBe("success");

    const devB = await createDevice({ deviceId: "dev-b", deviceName: "Desktop B", dest: cloud, startMs: 12_000 });
    await devB.dictionary.add("beta");
    const merged = await resolveInitialSync(
      {
        dest: cloud, service: devB.service, workspaces: devB.mgr, assetsFor: devB.assetsFor, rollbackStore: devB.rollbackStore,
        syncStateStore: devB.syncState, clock: devB.clock, device: { deviceId: devB.deviceId, deviceName: devB.deviceName },
        onPersonalDictionaryApplied: (w) => devB.dictionary.replaceAll(w),
      },
      "merge",
    );
    expect(merged.ok).toBe(true);
    expect(devB.dictionary.list()).toEqual(["alfa", "beta"]);

    devA.clock.advance(5_000);
    expect(["success", "unchanged"]).toContain((await devA.controller.runBidirectionalSync()).status); // solo descarga
    expect(devA.dictionary.list()).toEqual(["alfa", "beta"]);

    // Una palabra nueva en A llega a B; sin cambios no se vuelve a subir nada.
    await devA.dictionary.add("gamma");
    devA.clock.advance(5_000);
    await devA.controller.runBidirectionalSync();
    devB.clock.advance(20_000);
    await devB.controller.runBidirectionalSync();
    expect(devB.dictionary.list()).toEqual(["alfa", "beta", "gamma"]);
  });

  it("quitar la última palabra (global y de un espacio) desaparece en el otro equipo y no vuelve en este (spec 018)", async () => {
    const cloud = createSharedCloudDestination();
    const devA = await createDevice({ deviceId: "dev-a", deviceName: "Laptop A", dest: cloud, startMs: 10_000 });
    for (const id of ["ws-1", "ws-2"]) if (!(await devA.mgr.create({ id, name: id })).ok) throw new Error("create");
    const wordsIn = async (dev: typeof devA, id = "ws-1") => {
      const opened = await dev.mgr.open(id);
      if (!opened.ok) throw new Error("open");
      const dict = new PersonalDictionary(createWorkspaceDictionaryStore(opened.value.store));
      await dict.load();
      return dict;
    };
    const sync = async (dev: typeof devA) => {
      dev.clock.advance(20_000);
      expect(["success", "unchanged"]).toContain((await dev.controller.runBidirectionalSync()).status);
    };
    await devA.dictionary.add("alfa"); await (await wordsIn(devA)).add("beta");
    await sync(devA);
    const devB = await createDevice({ deviceId: "dev-b", deviceName: "Desktop B", dest: cloud, startMs: 12_000 });
    await sync(devB);
    expect([devB.dictionary.list(), (await wordsIn(devB)).list()]).toEqual([["alfa"], ["beta"]]);

    await devA.dictionary.remove("alfa"); await (await wordsIn(devA)).remove("beta");
    for (const dev of [devA, devB, devA, devB]) await sync(dev);
    for (const dev of [devA, devB]) expect([dev.dictionary.list(), (await wordsIn(dev)).list()]).toEqual([[], []]);

    const { files } = await devB.service.buildLocalState();
    expect(files.get("app/personal-dictionary.txt")?.byteLength).toBe(0);
    expect(files.get("workspaces/ws-1/dictionary.txt")?.byteLength).toBe(0);
    expect(files.has("workspaces/ws-2/dictionary.txt")).toBe(false); // nunca lo usó
  });

  it("las palabras de la página y las del espacio llegan al otro equipo; agregadas a la vez en los dos, no se pierde ninguna (spec 018 RF-3)", async () => {
    const cloud = createSharedCloudDestination();
    const devA = await createDevice({ deviceId: "dev-a", deviceName: "Laptop A", dest: cloud, startMs: 10_000 });
    if (!(await devA.mgr.create({ id: "ws-1", name: "Común" })).ok) throw new Error("create");
    const open = async (dev: typeof devA) => {
      const opened = await dev.mgr.open("ws-1");
      if (!opened.ok) throw new Error("open");
      const { store } = opened.value;
      const words = new PersonalDictionary(createWorkspaceDictionaryStore(store));
      await words.load();
      return { store, words, pages: new PagesRepo(store, dev.clock) };
    };
    const sync = async (dev: typeof devA) => {
      dev.clock.advance(20_000);
      expect(["success", "unchanged"]).toContain((await dev.controller.runBidirectionalSync()).status);
    };
    const setPageWords = async (dev: typeof devA, id: string, spellIgnoredWords: string[]) => {
      const r = await (await open(dev)).pages.setProps(id, { style: { spellIgnoredWords } });
      if (!r.ok) throw new Error(r.error.message);
    };
    /** Palabras de todas las páginas (incluye la copia de conflicto, si la hubo). */
    const pageWords = async (dev: typeof devA) => {
      const rows = await (await open(dev)).store.query<{ id: string }>("SELECT id FROM pages WHERE deleted_at IS NULL");
      const all = await Promise.all(rows.map(async ({ id }) => { const r = await (await open(dev)).pages.get(id); return r.ok ? r.value.style.spellIgnoredWords ?? [] : []; }));
      return [...new Set(all.flat())].sort();
    };

    const page = await new PageService((await open(devA)).store, devA.clock).create({ title: "Notas" });
    if (!page.ok) throw new Error(page.error.message);
    await setPageWords(devA, page.value.id, ["zurblo"]);
    await (await open(devA)).words.add("trampelo");
    await sync(devA);
    const devB = await createDevice({ deviceId: "dev-b", deviceName: "Desktop B", dest: cloud, startMs: 12_000 });
    await sync(devB);
    expect([await pageWords(devB), (await open(devB)).words.list()]).toEqual([["zurblo"], ["trampelo"]]);

    // Sin conexión, cada equipo agrega la suya en la misma página y en el mismo espacio.
    await setPageWords(devA, page.value.id, ["dea", "zurblo"]); await (await open(devA)).words.add("espacioa");
    await setPageWords(devB, page.value.id, ["deb", "zurblo"]); await (await open(devB)).words.add("espaciob");
    for (const dev of [devA, devB, devA, devB]) await sync(dev);
    for (const dev of [devA, devB]) {
      expect((await open(dev)).words.list()).toEqual(["espacioa", "espaciob", "trampelo"]);
      expect(await pageWords(dev)).toEqual(["dea", "deb", "zurblo"]);
    }
  });
});
