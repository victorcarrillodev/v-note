import { describe, it, expect, vi, afterEach } from "vitest";
import { FakeClock, ok, err, stableJson } from "@vnote/shared";
import { MemoryAssetStore, PageService } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { sha256Hex, type BackupDestination, type RemoteManifest, type SyncOutcome } from "../domain/destination";
import { AppBackupService } from "./appBackupService";
import { applyRemoteSync } from "./applyRemoteSync";
import { MemorySyncStateStore } from "./testSupport/memorySyncStateStore";
import { UnifiedBackupController } from "./unifiedBackupController";

const clock = { now: () => 0 } as never;
const okDest = () => Promise.resolve({ ok: true as const, value: {} as never });

describe("UnifiedBackupController", () => {
  it("syncNow sincroniza y publica el estado; los errores reintentables no se marcan fatales", async () => {
    const outcomes: SyncOutcome[] = [
      { status: "success", receipt: { manifest: { version: 3, updatedAt: 1, files: {} }, uploaded: 1, updated: 0, removed: 0 } },
      { status: "failed", error: { kind: "OFFLINE", message: "sin red", retryable: true } },
      { status: "failed", error: { kind: "AUTH", message: "token", retryable: false } },
    ];
    const syncTo = vi.fn(async () => outcomes.shift()!);
    const states: string[] = [];
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock });
    c.setContinuous(true);
    c.onStatus((s) => states.push(s.state));
    expect((await c.syncNow()).status).toBe("success");
    expect(c.status().state).toBe("ok");
    await c.syncNow();
    expect(c.status().state).toBe("retrying");
    await c.syncNow();
    expect(c.status().state).toBe("error");
    expect(states).toContain("syncing");
    c.dispose();
  });

  it("notifyChange invalida el espacio y agenda solo si el modo continuo está activo", async () => {
    const invalidate = vi.fn();
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "unchanged", manifest: null }));
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: invalidate, resetManifestCache: vi.fn() } as never, destination: okDest, clock, debounceMs: 0, maxWaitMs: 0 });
    c.setContinuous(false);
    c.notifyChange("w1");
    expect(invalidate).toHaveBeenCalledWith("w1");
    await new Promise((r) => setTimeout(r, 20));
    expect(syncTo).not.toHaveBeenCalled();
    c.setContinuous(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(syncTo).toHaveBeenCalledTimes(1);
    c.dispose();
  });

  it("flushOnClose sube lo pendiente solo si hay cambios sin subir y el modo continuo está activo (RF-104)", async () => {
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "unchanged", manifest: null }));
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock, debounceMs: 60_000, maxWaitMs: 60_000 });
    c.setContinuous(true);
    expect(await c.flushOnClose()).toBeNull();
    c.notifyChange("w1");
    expect(await c.flushOnClose()).not.toBeNull();
    expect(syncTo).toHaveBeenCalledTimes(1);
    c.dispose();
  });

  it("sin destino configurado informa el error sin lanzar", async () => {
    const c = new UnifiedBackupController({
      service: { syncTo: vi.fn(), invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never,
      destination: async () => ({ ok: false as const, error: { kind: "INVALID" as const, message: "sin destino", retryable: false } }),
      clock,
    });
    const r = await c.syncNow();
    expect(r.status).toBe("failed");
    expect(c.status().state).toBe("error");
    c.dispose();
  });

  it("reutiliza la misma instancia de destino entre respaldos (conserva sus ids remotos) hasta que cambia el destino", async () => {
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "unchanged", manifest: null }));
    const make = vi.fn(async () => ({ ok: true as const, value: {} as never }));
    const reset = vi.fn();
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: reset } as never, destination: make, clock });
    await c.syncNow();
    await c.syncNow();
    expect(make).toHaveBeenCalledTimes(1);
    c.destinationChanged();
    expect(reset).toHaveBeenCalled();
    await c.syncNow();
    expect(make).toHaveBeenCalledTimes(2);
    c.dispose();
  });

  it("una excepción en syncTo se informa como reintento y dos syncNow simultáneos comparten el trabajo", async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => { calls++; await gate; return { status: "unchanged", manifest: null }; });
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock });
    const p1 = c.syncNow();
    const p2 = c.syncNow();
    release();
    await Promise.all([p1, p2]);
    expect(calls).toBe(1);

    const boom = new UnifiedBackupController({ service: { syncTo: vi.fn(async () => { throw new Error("explotó"); }), invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock });
    boom.setContinuous(true);
    const r = await boom.syncNow();
    expect(r.status).toBe("failed");
    expect(boom.status().state).toBe("retrying");
    c.dispose();
    boom.dispose();
  });

  it("si crear el destino lanza una excepción, informa el error y no deja el estado en «syncing»", async () => {
    const c = new UnifiedBackupController({
      service: { syncTo: vi.fn(), invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never,
      destination: async () => { throw new Error("llavero bloqueado"); },
      clock,
    });
    const r = await c.syncNow();
    expect(r.status).toBe("failed");
    expect(c.status().state).not.toBe("syncing");
    expect(c.status().message).toContain("llavero bloqueado");
    c.dispose();
  });

  it("un respaldo manual no cancela el respaldo continuo ya pendiente", async () => {
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "unchanged", manifest: null }));
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock, debounceMs: 20, maxWaitMs: 40 });
    c.setContinuous(true);
    c.notifyChange("w1");
    await c.syncNow();
    expect(syncTo).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 80));
    expect(syncTo).toHaveBeenCalledTimes(2);
    c.dispose();
  });

  it("con el modo continuo apagado, un fallo transitorio del respaldo manual NO promete reintento automático", async () => {
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "failed", error: { kind: "OFFLINE", message: "sin red", retryable: true } }));
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock });
    await c.syncNow();
    expect(c.status().state).toBe("error");
    expect(c.status().message).toBe("sin red");
    c.dispose();
  });

  it("emite onRemoteApplied cuando syncTo trae cambios remotos (pull puro o pull+push)", async () => {
    const pulled = {
      workspacesChanged: true,
      touchedWorkspaceIds: ["ws-1"],
      updatedPagesByWorkspace: { "ws-1": ["p-1"] },
      conflictCopiesCreated: [],
    };
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "unchanged", manifest: null, pulled }));
    const c = new UnifiedBackupController({ service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never, destination: okDest, clock });
    const events: unknown[] = [];
    c.onRemoteApplied((p) => events.push(p));
    await c.syncNow();
    expect(events).toEqual([pulled]);
    c.dispose();
  });

  it("checkRemoteNow respeta enfriamiento mínimo con modo continuo activo y sondea periódicamente en segundo plano", async () => {
    let now = 10_000;
    const fakeClock = { now: () => now };
    const syncTo = vi.fn(async (): Promise<SyncOutcome> => ({ status: "unchanged", manifest: null }));
    const c = new UnifiedBackupController({
      service: { syncTo, invalidateWorkspace: vi.fn(), resetManifestCache: vi.fn() } as never,
      destination: okDest,
      clock: fakeClock,
      pollIntervalMs: 40,
    });

    // Con modo continuo apagado, checkRemoteNow no dispara sincronización automática
    expect(await c.checkRemoteNow()).toBeNull();
    expect(syncTo).not.toHaveBeenCalled();

    c.setContinuous(true);
    await c.checkRemoteNow({ minIntervalMs: 5_000 });
    expect(syncTo).toHaveBeenCalledTimes(1);

    // Dentro de la ventana de enfriamiento de 5 s no repite la llamada
    now += 2_000;
    expect(await c.checkRemoteNow({ minIntervalMs: 5_000 })).toBeNull();
    expect(syncTo).toHaveBeenCalledTimes(1);

    // Pasado el enfriamiento sí vuelve a revisar
    now += 4_000;
    await c.checkRemoteNow({ minIntervalMs: 5_000 });
    expect(syncTo).toHaveBeenCalledTimes(2);

    // El sondeo periódico en segundo plano revisa cambios remotos mientras continuous sigue activo
    await new Promise((r) => setTimeout(r, 70));
    expect(syncTo.mock.calls.length).toBeGreaterThanOrEqual(3);
    c.dispose();
  });
});

const enc = new TextEncoder();
const dec = new TextDecoder();

function createInMemoryRemoteDest(initial?: {
  files?: Record<string, Uint8Array>;
  manifest?: RemoteManifest | null;
}) {
  const store = new Map<string, Uint8Array>(Object.entries(initial?.files ?? {}));
  let manifest: RemoteManifest | null = initial?.manifest ?? null;
  let revCounter = 1;

  const dest: BackupDestination & {
    store: Map<string, Uint8Array>;
    setRemoteState(m: RemoteManifest | null, files?: Record<string, Uint8Array>): void;
    readManifestCalls: number;
    downloadFilesCalls: string[][];
    applyCalls: { expectedRevision?: string | null | undefined; putCount: number; removeCount: number }[];
    failNextApplyWith?: "REF_CONFLICT";
  } = {
    kind: "github",
    store,
    readManifestCalls: 0,
    downloadFilesCalls: [],
    applyCalls: [],
    setRemoteState(m, files) {
      manifest = m;
      if (files) {
        store.clear();
        for (const [k, v] of Object.entries(files)) store.set(k, v);
      }
    },
    async checkConnection() {
      return ok({ kind: "github", label: "vic/notes", writable: true });
    },
    async readManifest() {
      dest.readManifestCalls++;
      return ok(manifest);
    },
    async downloadFiles(paths) {
      dest.downloadFilesCalls.push([...paths]);
      const out = new Map<string, Uint8Array>();
      for (const p of paths) {
        const b = store.get(p);
        if (b) out.set(p, b);
      }
      return ok(out);
    },
    async downloadAll() {
      return ok(new Map(store));
    },
    async applyChanges(ops) {
      dest.applyCalls.push({
        expectedRevision: ops.expectedRevision,
        putCount: ops.put.length,
        removeCount: ops.remove.length,
      });
      if (dest.failNextApplyWith === "REF_CONFLICT") {
        dest.failNextApplyWith = undefined;
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió", retryable: true });
      }
      if (ops.expectedRevision !== undefined && ops.expectedRevision !== (manifest?.revision ?? null)) {
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió", retryable: true });
      }
      for (const f of ops.put) store.set(f.path, f.bytes);
      for (const r of ops.remove) store.delete(r);
      const nextRev = `rev-${++revCounter}`;
      manifest = { ...ops.nextManifest, revision: nextRev };
      return ok({ manifest, uploaded: ops.put.length, updated: 0, removed: ops.remove.length });
    },
  };
  return dest;
}

async function makeSyncHarness(opts: {
  deviceId?: string;
  deviceName?: string;
  dest?: BackupDestination;
  debounceMs?: number;
  maxWaitMs?: number;
  focusCooldownMs?: number;
  pollIntervalMs?: number | null;
  backoffDelaysMs?: readonly number[];
} = {}) {
  const clock = new FakeClock(10_000);
  const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  const assets = new MemoryAssetStore();
  let prefs: Record<string, unknown> = { theme: "light", lang: "es-MX" };
  const syncState = new MemorySyncStateStore({
    deviceId: opts.deviceId ?? "dev-a",
    deviceName: opts.deviceName ?? "Laptop",
    destinationFingerprint: "github:vic/notes",
    baseManifest: null,
    tombstones: [],
    pendingConflicts: [],
    lastSyncAt: null,
  });

  const service = new AppBackupService({
    workspaces: mgr,
    assetsFor: () => assets,
    clock,
    device: { deviceId: opts.deviceId ?? "dev-a", deviceName: opts.deviceName ?? "Laptop" },
    portablePreferences: () => prefs,
  });

  const dest = opts.dest ?? createInMemoryRemoteDest();
  const controller = new UnifiedBackupController({
    service,
    destination: async () => ok(dest),
    clock,
    ...(opts.debounceMs !== undefined ? { debounceMs: opts.debounceMs } : {}),
    ...(opts.maxWaitMs !== undefined ? { maxWaitMs: opts.maxWaitMs } : {}),
    ...(opts.focusCooldownMs !== undefined ? { focusCooldownMs: opts.focusCooldownMs } : {}),
    ...(opts.pollIntervalMs !== undefined ? { pollIntervalMs: opts.pollIntervalMs } : {}),
    ...(opts.backoffDelaysMs !== undefined ? { backoffDelaysMs: opts.backoffDelaysMs } : {}),
    bidirectional: {
      syncState,
      buildLocalState: (o) => service.buildLocalState(o),
      buildManifestV4: (f, p, o) => service.buildManifestV4(f, p, o),
      applyRemote: async (plan) => {
        const res = await applyRemoteSync(
          {
            workspaces: mgr,
            assetsFor: () => assets,
            onPreferencesApplied: (next) => {
              prefs = { ...prefs, ...next };
            },
          },
          plan,
        );
        if (!res.ok) throw new Error(res.error.message);
        return res.value;
      },
    },
  });

  return {
    clock,
    mgr,
    assets,
    syncState,
    service,
    dest,
    controller,
    getPrefs: () => prefs,
    setPrefs: (next: Record<string, unknown>) => { prefs = next; },
  };
}

describe("UnifiedBackupController bidireccional (T-051 a T-054)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("T-051: ejecuta ciclo bidireccional completo con mutex single-flight, descarga incremental y persistencia en SyncStateStore", async () => {
    const dest = createInMemoryRemoteDest();
    const h = await makeSyncHarness({ dest, pollIntervalMs: null });
    const w = await h.mgr.create({ name: "Estudio", id: "ws-1" });
    if (!w.ok) throw new Error("create");
    const open = await h.mgr.open("ws-1");
    if (!open.ok) throw new Error("open");
    await new PageService(open.value.store, h.clock).create({ title: "Nota inicial" });

    // Dos llamadas concurrentes comparten inFlight
    const [r1, r2] = await Promise.all([h.controller.runBidirectionalSync(), h.controller.runBidirectionalSync()]);
    expect(r1.status).toBe("success");
    expect(r2.status).toBe("success");
    expect(dest.applyCalls).toHaveLength(1);
    expect(h.controller.status().state).toBe("ok");

    const savedState = await h.syncState.load();
    expect(savedState?.baseManifest?.version).toBe(4);
    expect(savedState?.baseManifest?.revision).toBe("rev-2");
    expect(savedState?.lastSyncAt).toBe(10_000);

    // Simular un segundo equipo actualizando preferencias en remoto
    const remotePrefs = enc.encode(stableJson({
      version: 2,
      entries: {
        theme: { value: "forest", updatedAt: 15_000, deviceId: "dev-b" },
        lang: { value: "en", updatedAt: 15_000, deviceId: "dev-b" },
      },
    }));
    const currentManifest = savedState!.baseManifest!;
    const nextRemoteManifest: RemoteManifest = {
      ...currentManifest,
      revision: "rev-3",
      updatedAt: 15_000,
      deviceId: "dev-b",
      deviceName: "Desktop",
      files: {
        ...currentManifest.files,
        "app/preferences.json": { sha256: await sha256Hex(remotePrefs), size: remotePrefs.byteLength },
      },
    };
    dest.setRemoteState(nextRemoteManifest, {
      ...Object.fromEntries(dest.store),
      "app/preferences.json": remotePrefs,
    });

    h.clock.advance(6_000);
    const r3 = await h.controller.runBidirectionalSync();
    expect(r3.status).toBe("unchanged");
    // Solo descargó el archivo cambiado (app/preferences.json)
    expect(dest.downloadFilesCalls).toEqual([["app/preferences.json"]]);
    expect(h.getPrefs().theme).toBe("forest");
    expect(h.getPrefs().lang).toBe("en");
    h.controller.dispose();
  });

  it("T-052: reintenta automáticamente hasta 3 veces ante REF_CONFLICT releyendo y fusionando sin pisar cambios remotos", async () => {
    const dest = createInMemoryRemoteDest();
    const h = await makeSyncHarness({ dest, pollIntervalMs: null });
    const w = await h.mgr.create({ name: "Estudio", id: "ws-1" });
    if (!w.ok) throw new Error("create");

    // Primer applyChanges falla con REF_CONFLICT (simulando subida concurrente de otro equipo)
    dest.failNextApplyWith = "REF_CONFLICT";
    const r1 = await h.controller.runBidirectionalSync();
    expect(r1.status).toBe("success");
    expect(dest.applyCalls).toHaveLength(2);
    expect(dest.readManifestCalls).toBe(2);

    // Si falla 3 veces seguidas con REF_CONFLICT, devuelve failed
    const alwaysConflictDest: BackupDestination = {
      kind: "github",
      async checkConnection() { return ok({ kind: "github", label: "x", writable: true }); },
      async readManifest() { return ok(null); },
      async downloadAll() { return ok(new Map()); },
      async applyChanges() {
        return err({ kind: "REF_CONFLICT", message: "conflicto persistente", retryable: true });
      },
    };
    const h2 = await makeSyncHarness({ dest: alwaysConflictDest, pollIntervalMs: null });
    await h2.mgr.create({ name: "Uno", id: "ws-1" });
    const applySpy = vi.spyOn(alwaysConflictDest, "applyChanges");
    const r2 = await h2.controller.runBidirectionalSync();
    expect(r2.status).toBe("failed");
    expect(applySpy).toHaveBeenCalledTimes(3);

    h.controller.dispose();
    h2.controller.dispose();
  });

  it("T-053: disparadores onAppStart, onWindowFocus (enfriamiento 30 s), notifyPreferencesChange y sondeo periódico ligero", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const dest = createInMemoryRemoteDest();
    const h = await makeSyncHarness({
      dest,
      debounceMs: 50,
      maxWaitMs: 100,
      focusCooldownMs: 30_000,
      pollIntervalMs: 150_000,
    });
    const w = await h.mgr.create({ name: "Estudio", id: "ws-1" });
    if (!w.ok) throw new Error("create");

    // onAppStart no corre si continuous está apagado
    expect(await h.controller.onAppStart()).toBeNull();
    expect(dest.readManifestCalls).toBe(0);

    h.controller.setContinuous(true);
    await h.controller.onAppStart();
    expect(dest.readManifestCalls).toBe(1);
    expect(dest.applyCalls).toHaveLength(1);

    // onWindowFocus dentro de los 30 s -> ignorado por cooldown
    h.clock.advance(10_000);
    expect(await h.controller.onWindowFocus()).toBeNull();
    expect(dest.readManifestCalls).toBe(1);

    // onWindowFocus tras >= 30 s -> ejecuta sync
    h.clock.advance(25_000);
    await h.controller.onWindowFocus();
    expect(dest.readManifestCalls).toBe(2);

    // notifyPreferencesChange agenda por debounce
    h.setPrefs({ theme: "dark", lang: "en" });
    h.controller.notifyPreferencesChange();
    await vi.advanceTimersByTimeAsync(70);
    await vi.waitFor(() => {
      expect(dest.applyCalls).toHaveLength(2);
    });
    expect(dec.decode(dest.store.get("app/preferences.json")!)).toContain('"dark"');

    // Sondeo periódico ligero: solo llama readManifest sin descargar ni subir si no hubo cambios
    const dlBefore = dest.downloadFilesCalls.length;
    const applyBefore = dest.applyCalls.length;
    const readsBefore = dest.readManifestCalls;
    await vi.advanceTimersByTimeAsync(150_000);
    await vi.waitFor(() => {
      expect(dest.readManifestCalls).toBeGreaterThan(readsBefore);
    });
    expect(dest.downloadFilesCalls.length).toBe(dlBefore);
    expect(dest.applyCalls.length).toBe(applyBefore);

    h.controller.dispose();
  });

  it("T-054: transiciones de estado para OFFLINE/RATE_LIMIT (offline_pending + backoff/Retry-After), AUTH, QUOTA_EXCEEDED y UNSUPPORTED_VERSION", async () => {
    vi.useFakeTimers();

    // 1. OFFLINE -> offline_pending con backoff exponencial
    let mode: "offline" | "rate_limit" | "auth" | "quota" | "version" | "ok" = "offline";
    const errDest: BackupDestination = {
      kind: "google-drive",
      async checkConnection() { return ok({ kind: "google-drive", label: "Drive", writable: true }); },
      async readManifest() {
        if (mode === "offline") return err({ kind: "OFFLINE", message: "Sin internet", retryable: true });
        if (mode === "rate_limit") return err({ kind: "RATE_LIMIT", message: "Espera", retryable: true, retryAt: 15_000 });
        if (mode === "auth") return err({ kind: "AUTH", message: "Sesión expirada", retryable: false });
        if (mode === "quota") return err({ kind: "QUOTA_EXCEEDED", message: "Cuota llena", retryable: false });
        if (mode === "version") return ok({ version: 4, maxFormatVersion: 99, updatedAt: 1000, files: {} });
        return ok(null);
      },
      async applyChanges(ops) {
        return ok({ manifest: ops.nextManifest, uploaded: ops.put.length, updated: 0, removed: 0 });
      },
      async downloadAll() { return ok(new Map()); },
    };

    const h = await makeSyncHarness({
      dest: errDest,
      pollIntervalMs: null,
      backoffDelaysMs: [1000, 2000, 4000],
    });
    h.controller.setContinuous(true);

    await h.controller.syncNow();
    expect(h.controller.status().state).toBe("offline_pending");
    expect(h.controller.status().retryAt).toBe(11_000);

    // Al vencer el primer backoff reintenta y pasa a rate_limit con Retry-After exacto (15_000)
    mode = "rate_limit";
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.controller.status().state).toBe("offline_pending");
    expect(h.controller.status().retryAt).toBe(15_000);

    // AUTH -> paused_auth
    mode = "auth";
    await h.controller.syncNow();
    expect(h.controller.status().state).toBe("paused_auth");

    // QUOTA_EXCEEDED -> paused_quota
    mode = "quota";
    await h.controller.syncNow();
    expect(h.controller.status().state).toBe("paused_quota");

    // UNSUPPORTED_VERSION -> paused_version sin escribir en remoto
    const applySpy = vi.spyOn(errDest, "applyChanges");
    mode = "version";
    await h.controller.syncNow();
    expect(h.controller.status().state).toBe("paused_version");
    expect(applySpy).not.toHaveBeenCalled();

    h.controller.dispose();
  });

  it("notifyOnline reintenta de inmediato si estaba en offline_pending y no hace nada si está en paused_auth", async () => {
    vi.useFakeTimers();
    let mode: "offline" | "auth" | "ok" = "offline";
    const dest: BackupDestination = {
      kind: "google-drive",
      async checkConnection() { return ok({ kind: "google-drive", label: "Drive", writable: true }); },
      async readManifest() {
        if (mode === "offline") return err({ kind: "OFFLINE", message: "Sin internet", retryable: true });
        if (mode === "auth") return err({ kind: "AUTH", message: "Sesión expirada", retryable: false });
        return ok(null);
      },
      async applyChanges(ops) { return ok({ manifest: ops.nextManifest, uploaded: ops.put.length, updated: 0, removed: 0 }); },
      async downloadAll() { return ok(new Map()); },
    };

    const h = await makeSyncHarness({ dest, pollIntervalMs: null, backoffDelaysMs: [60_000] });
    h.controller.setContinuous(true);
    await h.controller.syncNow();
    expect(h.controller.status().state).toBe("offline_pending");

    mode = "ok";
    await h.controller.notifyOnline();
    expect(h.controller.status().state).toBe("ok");

    mode = "auth";
    await h.controller.syncNow();
    expect(h.controller.status().state).toBe("paused_auth");
    mode = "ok";
    expect(await h.controller.notifyOnline()).toBeNull();
    expect(h.controller.status().state).toBe("paused_auth");

    h.controller.dispose();
  });

  it("hydratePendingConflicts, removeConflict y clearConflicts mantienen una sola fuente de verdad (RF-106)", async () => {
    const h = await makeSyncHarness({
      deviceId: "dev-a",
      deviceName: "Linux",
    });
    await h.syncState.save({
      deviceId: "dev-a",
      deviceName: "Linux",
      destinationFingerprint: null,
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [
        { id: "c1", workspaceId: "ws-1", originalPageId: "p1", conflictPageId: "p1-conflict-1", title: "A (conflicto - Win, 2026-12-28)", sourceDeviceName: "Win", conflictAt: 10 },
        { id: "c2", workspaceId: "ws-1", originalPageId: "p2", conflictPageId: "p2-conflict-2", title: "B (conflicto - Win, 2026-12-28)", sourceDeviceName: "Win", conflictAt: 20 },
      ],
      lastSyncAt: 100,
    });

    const live = await h.controller.hydratePendingConflicts(async (r) => r.id === "c1");
    expect(live.map((r) => r.id)).toEqual(["c1"]);
    expect(h.controller.status().state).toBe("conflict");
    expect(h.controller.status().pendingConflicts?.map((r) => r.id)).toEqual(["c1"]);

    await h.controller.removeConflict("c1");
    expect(h.controller.status().pendingConflicts ?? []).toHaveLength(0);
    expect(h.controller.status().state).toBe("idle");

    await h.controller.addPendingConflicts([
      { id: "c3", workspaceId: "ws-1", originalPageId: "p3", conflictPageId: "p3-conflict-3", title: "C (conflicto - Win, 2026-12-28)", sourceDeviceName: "Win", conflictAt: 30 },
    ]);
    expect(h.controller.status().state).toBe("conflict");
    await h.controller.clearConflicts();
    expect(h.controller.status().pendingConflicts ?? []).toHaveLength(0);
    expect(h.controller.status().state).toBe("idle");

    h.controller.dispose();
  });

  it("al reiniciar la app (nueva instancia de AppBackupService) precarga baseFiles antes de buildLocalState y conserva los timestamps de preferencias", async () => {
    const dest = createInMemoryRemoteDest();
    const h1 = await makeSyncHarness({ dest, deviceId: "dev-win", deviceName: "Windows", pollIntervalMs: null });
    const w = await h1.mgr.create({ name: "Estudio", id: "ws-1" });
    if (!w.ok) throw new Error("create");
    h1.setPrefs({ theme: "dark", lang: "es-MX" });

    const r1 = await h1.controller.runBidirectionalSync();
    expect(r1.status).toBe("success");
    const firstPrefs = JSON.parse(dec.decode(dest.store.get("app/preferences.json")!));
    expect(firstPrefs.entries.theme).toEqual({ value: "dark", updatedAt: 10_000, deviceId: "dev-win" });
    h1.controller.dispose();

    // Reinicio simulado: nuevo AppBackupService SIN `device` fijo y nuevo controlador reutilizando `syncState` y `baseFiles`
    const savedState = await h1.syncState.load();
    const savedBase = await h1.syncState.loadBaseFiles("github");
    const syncState2 = new MemorySyncStateStore(savedState!);
    await syncState2.saveBaseFiles("github", savedBase);
    h1.clock.advance(60_000);

    const service2 = new AppBackupService({
      workspaces: h1.mgr,
      assetsFor: () => h1.assets,
      clock: h1.clock,
      portablePreferences: () => h1.getPrefs(),
    });
    const controller2 = new UnifiedBackupController({
      service: service2,
      destination: async () => ok(dest),
      clock: h1.clock,
      pollIntervalMs: null,
      bidirectional: {
        syncState: syncState2,
        buildLocalState: (o) => service2.buildLocalState(o),
        buildManifestV4: (f, p, o) => service2.buildManifestV4(f, p, o),
        applyRemote: async (plan) => {
          const res = await applyRemoteSync({ workspaces: h1.mgr, assetsFor: () => h1.assets }, plan);
          if (!res.ok) throw new Error(res.error.message);
          return res.value;
        },
      },
    });

    const applyCallsBefore = dest.applyCalls.length;
    const r2 = await controller2.runBidirectionalSync();
    expect(r2.status).toBe("unchanged");
    expect(dest.applyCalls).toHaveLength(applyCallsBefore);
    const secondPrefs = JSON.parse(dec.decode(dest.store.get("app/preferences.json")!));
    expect(secondPrefs.entries.theme).toEqual({ value: "dark", updatedAt: 10_000, deviceId: "dev-win" });
    controller2.dispose();
  });

  it("propaga deviceIdFactory y defaultDeviceName cuando syncState inicia vacío", async () => {
    const dest = createInMemoryRemoteDest();
    const clock = new FakeClock(50_000);
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const assets = new MemoryAssetStore();
    await mgr.create({ name: "Estudio", id: "ws-1" });
    const syncState = new MemorySyncStateStore();
    const service = new AppBackupService({
      workspaces: mgr,
      assetsFor: () => assets,
      clock,
      portablePreferences: () => ({ theme: "light" }),
    });
    const controller = new UnifiedBackupController({
      service,
      destination: async () => ok(dest),
      clock,
      pollIntervalMs: null,
      bidirectional: {
        syncState,
        deviceIdFactory: () => "win-uuid-123",
        defaultDeviceName: "Windows",
        buildLocalState: (o) => service.buildLocalState(o),
        buildManifestV4: (f, p, o) => service.buildManifestV4(f, p, o),
        applyRemote: async (plan) => {
          const res = await applyRemoteSync({ workspaces: mgr, assetsFor: () => assets }, plan);
          if (!res.ok) throw new Error(res.error.message);
          return res.value;
        },
      },
    });

    const r = await controller.runBidirectionalSync();
    expect(r.status).toBe("success");
    const st = await syncState.load();
    expect(st?.deviceId).toBe("win-uuid-123");
    expect(st?.deviceName).toBe("Windows");
    const prefs = JSON.parse(dec.decode(dest.store.get("app/preferences.json")!));
    expect(prefs.entries.theme.deviceId).toBe("win-uuid-123");
    controller.dispose();
  });
});
