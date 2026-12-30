// Integración del respaldo unificado en la aplicación: respaldar todos los espacios en una carpeta y restaurarlos como espacios nuevos.
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock, MemoryKeychain, stableJson } from "@vnote/shared";
import { choose } from "@vnote/shared/testing";
import { DocStore, MemoryAssetStore, PageService, fromYjs, sha256Hex, type AssetStore, type SqlStore } from "@vnote/modules/content";
import { appendTextUpdate, para, updateFor } from "@vnote/modules/content/testing/builders";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import {
  AppBackupService,
  BackupService,
  GitHubTokenStore,
  LocalFolderDestination,
  PackedDestination,
  RestoreSource,
  UnifiedBackupController,
  type FileChange,
  type FolderSyncPort,
  type LocalSyncState,
  type RemoteManifest,
  type SyncStateStore,
} from "@vnote/modules/backup";
import { saveUnifiedConfig } from "@vnote/modules/backup/ui";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { MemoryPreferences, saveStatusStore } from "@vnote/modules/settings/ui";
import { SyncedAppearance } from "../design/SyncedAppearance";
import { App } from "./App";

const enc = new TextEncoder();
const dec = new TextDecoder();

function createMemorySyncStateStore(initial?: Partial<LocalSyncState>): SyncStateStore {
  let state: LocalSyncState | null = initial
    ? {
        deviceId: initial.deviceId ?? "dev-local",
        deviceName: initial.deviceName ?? "Este equipo",
        destinationFingerprint: initial.destinationFingerprint ?? null,
        baseManifest: initial.baseManifest ?? null,
        tombstones: initial.tombstones ?? [],
        pendingConflicts: initial.pendingConflicts ?? [],
        lastSyncAt: initial.lastSyncAt ?? null,
      }
    : null;
  const baseFiles = new Map<string, Map<string, Uint8Array>>();
  return {
    async load() {
      return state ? structuredClone(state) : null;
    },
    async save(next) {
      state = structuredClone(next);
    },
    async clearDestinationState() {
      baseFiles.clear();
      if (!state) return;
      state = { ...state, destinationFingerprint: null, baseManifest: null, tombstones: [], pendingConflicts: [], lastSyncAt: null };
    },
    async loadBaseFiles(destinationId) {
      const stored = baseFiles.get(destinationId);
      const out = new Map<string, Uint8Array>();
      if (stored) for (const [k, v] of stored) out.set(k, new Uint8Array(v));
      return out;
    },
    async saveBaseFiles(destinationId, files) {
      const copy = new Map<string, Uint8Array>();
      for (const [k, v] of files) copy.set(k, new Uint8Array(v));
      baseFiles.set(destinationId, copy);
    },
  };
}

function packedForDisk(disk: Map<string, Uint8Array>): PackedDestination {
  return new PackedDestination(
    new LocalFolderDestination({
      label: "/disk",
      readFile: async (p) => disk.get(p) ?? null,
      writeFile: async (p, b) => { disk.set(p, b); },
      removeFile: async (p) => { disk.delete(p); },
      listFiles: async () => [...disk.keys()],
    }),
  );
}

async function readRemoteFiles(disk: Map<string, Uint8Array>): Promise<Map<string, Uint8Array>> {
  const res = await packedForDisk(disk).downloadAll();
  if (!res.ok) throw new Error(res.error.message);
  return res.value;
}

async function putRemoteFiles(
  disk: Map<string, Uint8Array>,
  opts: {
    base?: RemoteManifest | null;
    updates?: Record<string, Uint8Array>;
    deletes?: string[];
    tombstones?: RemoteManifest["tombstones"];
    updatedAt: number;
    deviceId?: string;
    deviceName?: string;
    revision?: string;
  },
): Promise<RemoteManifest> {
  const nextFiles: RemoteManifest["files"] = { ...(opts.base?.files ?? {}) };
  const put: FileChange[] = [];
  for (const path of opts.deletes ?? []) {
    delete nextFiles[path];
  }
  for (const [path, bytes] of Object.entries(opts.updates ?? {})) {
    const sha256 = await sha256Hex(bytes);
    nextFiles[path] = { sha256, size: bytes.byteLength };
    put.push({ path, bytes, sha256, size: bytes.byteLength });
  }
  const manifest: RemoteManifest = {
    version: 4,
    maxFormatVersion: 2,
    revision: opts.revision ?? `rev-${opts.updatedAt}`,
    updatedAt: opts.updatedAt,
    deviceId: opts.deviceId ?? "dev-remote",
    deviceName: opts.deviceName ?? "Otro equipo",
    tombstones: opts.tombstones ?? opts.base?.tombstones ?? [],
    files: nextFiles,
  };
  const applied = await packedForDisk(disk).applyChanges({
    put,
    remove: opts.deletes ?? [],
    nextManifest: manifest,
  });
  if (!applied.ok) throw new Error(applied.error.message);
  return applied.value.manifest;
}

async function mount(opts: {
  withSyncState?: boolean;
  continuous?: boolean;
  workspaces?: string[];
  initialTheme?: string;
} = {}) {
  const clock = new FakeClock(Date.UTC(2026, 10, 27, 12, 0));
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  for (const name of opts.workspaces ?? ["Personal", "Estudio"]) {
    await workspaces.create({ name });
  }
  const assets = new Map<string, AssetStore>();
  const assetsFor = (l: string) => { if (!assets.has(l)) assets.set(l, new MemoryAssetStore()); return assets.get(l)!; };
  const disk = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const folderPort = (path: string): FolderSyncPort => ({
    label: path,
    readFile: async (p) => disk.get(p) ?? null,
    writeFile: async (p, b) => { writes.push(p); disk.set(p, b); },
    removeFile: async (p) => { disk.delete(p); },
    listFiles: async () => [...disk.keys()],
  });
  const keychain = new MemoryKeychain();
  const noNet = (async () => { throw new Error("sin red"); }) as never;
  const preferences = new MemoryPreferences();
  if (opts.initialTheme) preferences.set("theme", opts.initialTheme);
  if (opts.withSyncState) {
    saveUnifiedConfig(preferences, {
      destination: { kind: "local-folder" },
      folderPath: "/respaldo",
      continuous: opts.continuous ?? false,
    });
  }
  const syncState = opts.withSyncState ? createMemorySyncStateStore() : undefined;
  const i18n = await createI18n();
  const user = userEvent.setup();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <App
        services={{
          workspaces, clock,
          backup: {
            platform: "desktop",
            assetsFor,
            createService: (ws, store) => new BackupService({ store, assets: assetsFor(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }),
            createRestoreSource: () => new RestoreSource({ fetch: noNet }),
            onTick: () => () => {},
          },
          unifiedBackup: {
            keychain,
            fetch: noNet,
            folderPort,
            pickFolder: async () => "/respaldo",
            ...(syncState ? { syncState } : {}),
          },
          pickFolder: async () => "/respaldo",
        }}
        preferences={preferences}
      />
    </I18nextProvider>,
  );
  return { user, workspaces, disk, writes, clock, preferences, syncState, i18n, ...view };
}

afterEach(() => {
  vi.restoreAllMocks();
  saveStatusStore.reset();
  for (const attr of ["data-theme", "data-palette", "data-font", "data-density"]) {
    document.documentElement.removeAttribute(attr);
  }
});

describe("respaldo unificado en la aplicación", () => {
  it("respalda todos los espacios en la carpeta elegida y no reescribe si nada cambió", async () => {
    const { user, workspaces, disk, writes, clock } = await mount();
    await user.click(await screen.findByRole("button", { name: "Respaldo" }));
    await user.click(await screen.findByRole("button", { name: "Elegir carpeta" }));
    await screen.findAllByText("/respaldo");
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });
    expect(disk.size).toBeLessThanOrEqual(3);
    const ids = (await workspaces.list()) as { ok: true; value: { id: string }[] };
    const packedFiles = await readRemoteFiles(disk);
    for (const w of ids.value) expect([...packedFiles.keys()].some((k) => k.startsWith(`workspaces/${w.id}/`))).toBe(true);
    expect(packedFiles.has("app/workspaces.json")).toBe(true);

    // El segundo respaldo cuenta solo si de verdad terminó: con el reloj adelantado cambia la hora del último respaldo.
    await waitFor(() => expect(screen.getByRole("button", { name: "Respaldar ahora" })).toBeEnabled(), { timeout: 15_000 });
    const before = (await screen.findByText(/Último respaldo/)).textContent;
    writes.length = 0;
    clock.set(Date.UTC(2026, 10, 28, 12, 0));
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    await waitFor(() => expect(screen.getByText(/Último respaldo/).textContent).not.toBe(before), { timeout: 15_000 });
    expect(writes).toEqual([]);
  }, 30_000);

  it("restaurar todo actualiza los espacios existentes in-place sin leyenda «(restaurado)» ni duplicados", async () => {
    const { user, workspaces } = await mount();
    await user.click(await screen.findByRole("button", { name: "Respaldo" }));
    await user.click(await screen.findByRole("button", { name: "Elegir carpeta" }));
    await screen.findAllByText("/respaldo");
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Respaldar ahora" })).toBeEnabled(), { timeout: 15_000 });
    await user.click(screen.getByRole("button", { name: "Restaurar todo" }));
    await user.click(await screen.findByRole("button", { name: "Restaurar" }));
    expect(await screen.findByText("Se restauraron 2 espacios.", {}, { timeout: 15_000 })).toBeInTheDocument();
    const list = (await workspaces.list()) as { ok: true; value: { name: string }[] };
    expect(list.value.map((w) => w.name).sort()).toEqual(["Estudio", "Personal"]);
  }, 30_000);

  it("en una PC nueva sin espacios permite abrir el panel unificado desde la bienvenida y sincronizar sin crear espacios basura", async () => {
    const clock = new FakeClock(Date.UTC(2026, 11, 8, 12, 0));
    const sharedDisk = new Map<string, Uint8Array>();
    const folderPort = (path: string): FolderSyncPort => ({
      label: path,
      readFile: async (p) => sharedDisk.get(p) ?? null,
      writeFile: async (p, b) => { sharedDisk.set(p, b); },
      removeFile: async (p) => { sharedDisk.delete(p); },
      listFiles: async () => [...sharedDisk.keys()],
    });

    // PC A prepara un espacio "Sistemas" con una página "Kernel" y lo sube al destino compartido
    const wsA = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const createdA = await wsA.create({ name: "Sistemas" });
    if (!createdA.ok) throw new Error("wsA");
    const openA = await wsA.open(createdA.value.id);
    if (!openA.ok) throw new Error("openA");
    await new PageService(openA.value.store, clock).create({ title: "Kernel" });
    const assetsA = new Map<string, AssetStore>();
    const assetsForA = (l: string) => { if (!assetsA.has(l)) assetsA.set(l, new MemoryAssetStore()); return assetsA.get(l)!; };
    await new AppBackupService({ workspaces: wsA, assetsFor: assetsForA, clock }).syncTo(new LocalFolderDestination(folderPort("/drive")));

    // PC B arranca vacía (pantalla de bienvenida, 0 espacios)
    const wsB = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const assetsB = new Map<string, AssetStore>();
    const assetsForB = (l: string) => { if (!assetsB.has(l)) assetsB.set(l, new MemoryAssetStore()); return assetsB.get(l)!; };
    const keychain = new MemoryKeychain();
    const noNet = (async () => { throw new Error("sin red"); }) as never;
    const i18n = await createI18n();
    const user = userEvent.setup();

    render(
      <I18nextProvider i18n={i18n}>
        <App
          services={{
            workspaces: wsB,
            clock,
            backup: { platform: "desktop", assetsFor: assetsForB, createService: (ws, store) => new BackupService({ store, assets: assetsForB(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }), createRestoreSource: () => new RestoreSource({ fetch: noNet }), onTick: () => () => {} },
            unifiedBackup: { keychain, fetch: noNet, folderPort, pickFolder: async () => "/drive" },
            pickFolder: async () => "/drive",
          }}
          preferences={new MemoryPreferences()}
        />
      </I18nextProvider>,
    );

    // Desde la pantalla de bienvenida abre el sub-flujo de nube y entra al panel unificado
    await user.click(await screen.findByRole("button", { name: /Conectar con la nube/i }));
    await user.click(await screen.findByRole("button", { name: /Carpeta en tu equipo/i }));
    await user.click(await screen.findByRole("button", { name: "Elegir carpeta" }));
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));

    // Trae automáticamente el espacio "Sistemas" con su página "Kernel", sin "(restaurado)" y lo abre
    expect(await screen.findByRole("treeitem", { name: "Kernel" }, { timeout: 15_000 })).toBeInTheDocument();
    const listB = await wsB.list();
    expect(listB.ok && listB.value.map((w) => ({ id: w.id, name: w.name }))).toEqual([
      { id: createdA.value.id, name: "Sistemas" },
    ]);
  }, 30_000);

  it("refresca en vivo el árbol y el documento abierto en la PC B cuando la PC A escribe cambios", async () => {
    const clock = new FakeClock(Date.UTC(2026, 11, 8, 15, 0));
    const sharedDisk = new Map<string, Uint8Array>();
    const folderPort = (path: string): FolderSyncPort => ({
      label: path,
      readFile: async (p) => sharedDisk.get(p) ?? null,
      writeFile: async (p, b) => { sharedDisk.set(p, b); },
      removeFile: async (p) => { sharedDisk.delete(p); },
      listFiles: async () => [...sharedDisk.keys()],
    });
    const dest = new LocalFolderDestination(folderPort("/drive"));

    // PC A crea "Sistemas" con la página "Redes" y su texto inicial, y sincroniza
    const wsA = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const createdA = await wsA.create({ name: "Sistemas" });
    if (!createdA.ok) throw new Error("wsA");
    const wsId = createdA.value.id;
    const openA = await wsA.open(wsId);
    if (!openA.ok) throw new Error("openA");
    const svcA = new PageService(openA.value.store, clock);
    const pRedes = await svcA.create({ title: "Redes" });
    if (!pRedes.ok) throw new Error("pRedes");
    await svcA.saveUpdate(pRedes.value.id, updateFor([para("TCP/IP base")]));
    const assetsA = new Map<string, AssetStore>();
    const assetsForA = (l: string) => { if (!assetsA.has(l)) assetsA.set(l, new MemoryAssetStore()); return assetsA.get(l)!; };
    const backupA = new AppBackupService({ workspaces: wsA, assetsFor: assetsForA, clock });
    await backupA.syncTo(dest);

    // PC B arranca ya vinculada al mismo destino con modo continuo activo
    const wsB = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const assetsB = new Map<string, AssetStore>();
    const assetsForB = (l: string) => { if (!assetsB.has(l)) assetsB.set(l, new MemoryAssetStore()); return assetsB.get(l)!; };
    const prefsB = new MemoryPreferences();
    saveUnifiedConfig(prefsB, { destination: { kind: "local-folder" }, folderPath: "/drive", continuous: true });
    const keychain = new MemoryKeychain();
    const noNet = (async () => { throw new Error("sin red"); }) as never;
    const i18n = await createI18n();
    const user = userEvent.setup();

    function LiveProbe({ pageId, controller }: { pageId: string; controller: { store: SqlStore; onRemotePageUpdated?: (pageId: string, cb: () => void) => () => void } }) {
      const [rev, setRev] = React.useState(0);
      const [body, setBody] = React.useState("");
      React.useEffect(() => controller.onRemotePageUpdated?.(pageId, () => setRev((r) => r + 1)), [controller, pageId]);
      React.useEffect(() => {
        void new DocStore(controller.store, clock).load(pageId).then((d) => {
          if (!d.ok) return;
          const txt = fromYjs(d.value.getXmlFragment("doc"))
            .map((b) => (Array.isArray(b.content) ? b.content.map((i) => (i.type === "text" ? i.text : "")).join("") : ""))
            .join("\n");
          setBody(txt);
        });
      }, [controller, pageId, rev]);
      return <div data-testid="live-page-body">{body}</div>;
    }
    const React = await import("react");

    render(
      <I18nextProvider i18n={i18n}>
        <App
          services={{
            workspaces: wsB,
            clock,
            backup: { platform: "desktop", assetsFor: assetsForB, createService: (ws, store) => new BackupService({ store, assets: assetsForB(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }), createRestoreSource: () => new RestoreSource({ fetch: noNet }), onTick: () => () => {} },
            unifiedBackup: { keychain, fetch: noNet, folderPort, pickFolder: async () => "/drive" },
            pickFolder: async () => "/drive",
          }}
          preferences={prefsB}
          renderPageBody={(pageId, controller) => <LiveProbe pageId={pageId} controller={controller as never} />}
        />
      </I18nextProvider>,
    );

    // Al arrancar con modo continuo activo, PC B descarga automáticamente "Sistemas" y muestra "Redes"
    await user.click(await screen.findByRole("treeitem", { name: "Redes" }, { timeout: 15_000 }));
    await waitFor(() => expect(screen.getByTestId("live-page-body")).toHaveTextContent("TCP/IP base"));

    // Ahora PC A escribe en "Redes" y crea una nueva página "DNS", y sincroniza al destino compartido
    clock.advance(10_000);
    const docA = await new DocStore(openA.value.store, clock).load(pRedes.value.id);
    if (!docA.ok) throw new Error("docA");
    await svcA.saveUpdate(pRedes.value.id, appendTextUpdate(docA.value, " + HTTP/3"));
    await svcA.create({ title: "DNS" });
    backupA.invalidateWorkspace(wsId);
    await backupA.syncTo(dest);

    // Al volver a enfocar la ventana en PC B, revisa cambios remotos y actualiza tanto el árbol ("DNS") como la página abierta ("+ HTTP/3")
    clock.advance(10_000);
    window.dispatchEvent(new Event("focus"));

    expect(await screen.findByText("DNS", {}, { timeout: 15_000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("live-page-body")).toHaveTextContent("TCP/IP base + HTTP/3"), { timeout: 15_000 });
  }, 30_000);
});

describe("sincronización bidireccional en la aplicación (T-072 a T-075)", () => {
  it("T-072: cambiar tema, idioma y apariencia notifica al controlador y se incluye en app/preferences.json", async () => {
    const notifySpy = vi.spyOn(UnifiedBackupController.prototype, "notifyPreferencesChange");
    const { user, disk } = await mount({ withSyncState: true, initialTheme: "light" });
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await within(side).findByRole("button", { name: "Nueva página" });

    // Cambiar tema desde Ajustes
    await user.click(screen.getByRole("button", { name: "Ajustes" }));
    await user.click(await screen.findByRole("radio", { name: "Oscuro" }));
    expect(notifySpy).toHaveBeenCalledTimes(1);

    // Cambiar apariencia (densidad)
    await user.click(screen.getByRole("radio", { name: "Compacta" }));
    expect(notifySpy.mock.calls.length).toBeGreaterThanOrEqual(2);

    // Cambiar idioma
    await choose(user, screen.getByLabelText("Idioma"), "en");
    expect(notifySpy.mock.calls.length).toBeGreaterThanOrEqual(3);
    await user.keyboard("{Escape}");

    // Sincronizar ahora escribe app/preferences.json dentro del paquete con las preferencias portables
    await user.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(async () => {
      const files = await readRemoteFiles(disk);
      expect(files.has("app/preferences.json")).toBe(true);
    }, { timeout: 15_000 });
    const remoteFiles = await readRemoteFiles(disk);
    const savedPrefs = JSON.parse(dec.decode(remoteFiles.get("app/preferences.json")!)) as {
      version: number;
      entries: Record<string, { value: unknown }>;
    };
    expect(savedPrefs.version).toBe(2);
    expect(savedPrefs.entries.theme?.value).toBe("dark");
    expect(savedPrefs.entries.density?.value).toBe("compact");
    expect(savedPrefs.entries.lang?.value).toBe("en");
  }, 30_000);

  it("T-072: las preferencias remotas se aplican en caliente sin recargar y notifican ventanas secundarias", async () => {
    const { user, disk, clock, preferences, syncState } = await mount({ withSyncState: true, initialTheme: "light" });
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await within(side).findByRole("button", { name: "Nueva página" });

    // Montar una ventana secundaria simulada con SyncedAppearance compartiendo las preferencias del dispositivo
    render(<SyncedAppearance preferences={preferences}><div data-testid="secondary" /></SyncedAppearance>);

    const storageEvents: string[] = [];
    const onStorage = (e: StorageEvent) => { if (e.key) storageEvents.push(e.key); };
    window.addEventListener("storage", onStorage);

    // Sincronización inicial
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });
    const baseState = await syncState!.load();
    expect(baseState?.baseManifest).not.toBeNull();

    // Otro equipo actualiza tema, densidad, tipografía e idioma en remoto
    const notifySpy = vi.spyOn(UnifiedBackupController.prototype, "notifyPreferencesChange");
    clock.advance(10_000);
    const remotePrefs = enc.encode(stableJson({
      version: 2,
      entries: {
        theme: { value: "ambar", updatedAt: clock.now(), deviceId: "dev-other" },
        font: { value: "serif", updatedAt: clock.now(), deviceId: "dev-other" },
        density: { value: "compact", updatedAt: clock.now(), deviceId: "dev-other" },
        lang: { value: "en", updatedAt: clock.now(), deviceId: "dev-other" },
      },
    }));
    await putRemoteFiles(disk, {
      base: baseState!.baseManifest,
      updates: { "app/preferences.json": remotePrefs },
      updatedAt: clock.now(),
    });

    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(document.documentElement.getAttribute("data-palette")).toBe("ambar"), { timeout: 15_000 });
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-font")).toBe("serif");
    expect(document.documentElement.getAttribute("data-density")).toBe("compact");
    expect(preferences.get("theme")).toBe("ambar");
    expect(preferences.get("density")).toBe("compact");
    expect(preferences.get("language")).toBe("en");
    expect(await within(side).findByRole("button", { name: "New page" })).toBeInTheDocument();
    expect(storageEvents).toEqual(expect.arrayContaining(["vnote:theme", "vnote:density", "vnote:font"]));
    expect(notifySpy).not.toHaveBeenCalled();

    window.removeEventListener("storage", onStorage);
  }, 30_000);

  it("T-073: ciclo de vida en arranque, window.focus y online, limpiando listeners al desmontar", async () => {
    const startSpy = vi.spyOn(UnifiedBackupController.prototype, "onAppStart");
    const focusSpy = vi.spyOn(UnifiedBackupController.prototype, "onWindowFocus");
    const syncSpy = vi.spyOn(UnifiedBackupController.prototype, "syncNow");

    const { clock, unmount } = await mount({ withSyncState: true, continuous: true });
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await within(side).findByRole("button", { name: "Nueva página" });
    await waitFor(() => expect(startSpy).toHaveBeenCalledTimes(1));

    const syncCallsAfterStart = syncSpy.mock.calls.length;
    clock.advance(40_000);
    act(() => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(focusSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(syncSpy.mock.calls.length).toBeGreaterThan(syncCallsAfterStart));

    const notifySpy = vi.spyOn(UnifiedBackupController.prototype, "notifyOnline");
    act(() => { window.dispatchEvent(new Event("online")); });
    // Con todo al día, «online» solo avisa al controlador; no fuerza otra sincronización (63b1f50).
    await waitFor(() => expect(notifySpy).toHaveBeenCalledTimes(1));

    // Al desmontar, no deben dispararse nuevos eventos
    const focusCallsBeforeUnmount = focusSpy.mock.calls.length;
    const syncCallsBeforeUnmount = syncSpy.mock.calls.length;
    unmount();
    act(() => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
    });
    expect(focusSpy.mock.calls.length).toBe(focusCallsBeforeUnmount);
    expect(syncSpy.mock.calls.length).toBe(syncCallsBeforeUnmount);
  }, 30_000);

  it("T-073: ActiveEditorGuard difiere la página en edición activa y la aplica al terminar de editar", async () => {
    const { user, workspaces, disk, clock, syncState } = await mount({ withSyncState: true, continuous: true, workspaces: ["Personal"] });
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await user.click(await within(side).findByRole("button", { name: "Nueva página" }));
    const titleBox = await screen.findByLabelText("Título de la página");
    await user.type(titleBox, "Borrador local{Enter}");
    await waitFor(() => expect(screen.getAllByRole("treeitem", { name: "Borrador local" }).length).toBeGreaterThan(0));

    // Primer sync para subir la página
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });
    // En modo continuo espera a que termine la subida antes de leer el destino.
    await waitFor(() => expect(screen.getByText("Al día")).toBeInTheDocument(), { timeout: 15_000 });
    const st = await syncState!.load();
    const list = (await workspaces.list()) as { ok: true; value: { id: string }[] };
    const wsId = list.value[0]!.id;
    const remoteFiles = await readRemoteFiles(disk);
    const pagePath = [...remoteFiles.keys()].find((k) => k.startsWith(`workspaces/${wsId}/data/`) && k.endsWith(".json"))!;
    const remoteJson = JSON.parse(dec.decode(remoteFiles.get(pagePath)!)) as Record<string, unknown>;

    // Otro equipo modifica la misma página en remoto
    clock.advance(20_000);
    remoteJson.title = "Título remoto actualizado";
    remoteJson.updatedAt = clock.now();
    await putRemoteFiles(disk, {
      base: st!.baseManifest,
      updates: { [pagePath]: enc.encode(stableJson(remoteJson)) },
      updatedAt: clock.now(),
    });

    // La persona enfoca el título para editar activamente la página abierta
    await user.click(titleBox);
    expect(titleBox).toHaveFocus();

    // Disparamos sync mientras edita activamente (window focus tras el enfriamiento) sin mover el foco fuera del editor
    clock.advance(40_000);
    act(() => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(screen.getByText("Al día")).toBeInTheDocument(), { timeout: 15_000 });
    await new Promise((r) => setTimeout(r, 150));
    // El título en edición NO fue sobrescrito
    expect((screen.getByLabelText("Título de la página") as HTMLTextAreaElement).value).toBe("Borrador local");

    // Al salir de la edición activa (p. ej. abriendo Respaldo y volviendo a la página), se aplica la página diferida
    await user.click(screen.getByRole("button", { name: "Respaldo" }));
    await waitFor(
      () => expect(screen.getByRole("treeitem", { name: "Título remoto actualizado" })).toBeInTheDocument(),
      { timeout: 15_000 },
    );
  }, 30_000);

  it("T-074: recarga espacios y páginas en vivo tras sync remoto", async () => {
    const { user, workspaces, disk, clock, syncState } = await mount({ withSyncState: true, workspaces: ["Personal"] });
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await within(side).findByRole("button", { name: "Nueva página" });

    // Sync inicial
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });
    const st = await syncState!.load();
    const list = (await workspaces.list()) as { ok: true; value: { id: string }[] };
    const wsId = list.value[0]!.id;

    // Otro dispositivo crea una página en el espacio abierto y un segundo espacio
    clock.advance(15_000);
    const newPageId = "remote-page-1";
    const newPageBytes = enc.encode(stableJson({
      id: newPageId,
      parentId: null,
      position: "a0",
      title: "Nota creada en otro equipo",
      icon: null,
      cover: null,
      kind: "note",
      favorite: false,
      style: {},
      description: null,
      locked: false,
      coverCredit: null,
      createdAt: clock.now(),
      updatedAt: clock.now(),
      deletedAt: null,
      deletedRootId: null,
      blocks: [],
    }));
    const newWsMeta = enc.encode(stableJson({
      version: 3,
      workspaces: [
        { id: wsId, name: "Personal", isCaptureDefault: true },
        { id: "ws-remote-2", name: "Laboratorio", isCaptureDefault: false },
      ],
    }));
    await putRemoteFiles(disk, {
      base: st!.baseManifest,
      updates: {
        [`workspaces/${wsId}/data/${newPageId}.json`]: newPageBytes,
        "app/workspaces.json": newWsMeta,
      },
      updatedAt: clock.now(),
    });

    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByRole("treeitem", { name: "Nota creada en otro equipo" }, { timeout: 15_000 })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Espacio activo/ }));
    expect(await screen.findByRole("menuitem", { name: /Laboratorio/ })).toBeInTheDocument();
  }, 30_000);

  it("T-074: si el espacio activo fue eliminado remotamente, cambia a otro disponible y muestra aviso informativo", async () => {
    const { user, workspaces, disk, clock, syncState } = await mount({ withSyncState: true, workspaces: ["Personal", "Estudio"] });
    await screen.findByRole("button", { name: /Espacio activo: Personal/ });

    // Sync inicial
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });
    const st = await syncState!.load();
    const list = (await workspaces.list()) as { ok: true; value: { id: string; name: string }[] };
    const personal = list.value.find((w) => w.name === "Personal")!;
    const estudio = list.value.find((w) => w.name === "Estudio")!;

    // Otro equipo elimina Personal con lápida
    clock.advance(15_000);
    const personalPaths = [...disk.keys()].filter((k) => k.startsWith(`workspaces/${personal.id}/`));
    const tombstones = [{
      kind: "workspace" as const,
      id: personal.id,
      deletedAt: clock.now(),
      deviceId: "dev-remote",
    }];
    const nextWsMeta = enc.encode(stableJson({
      version: 3,
      workspaces: [{ id: estudio.id, name: "Estudio", isCaptureDefault: true }],
    }));
    await putRemoteFiles(disk, {
      base: st!.baseManifest,
      deletes: personalPaths,
      updates: { "app/workspaces.json": nextWsMeta },
      tombstones,
      updatedAt: clock.now(),
    });

    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(
      () => expect(screen.getByRole("button", { name: "Espacio activo: Estudio" })).toBeInTheDocument(),
      { timeout: 15_000 },
    );
    expect(await screen.findByText(/espacio activo fue eliminado/i)).toBeInTheDocument();
  }, 30_000);

  it("T-075: un cambio de título en ambos equipos se combina sin copia de conflicto ni aviso", async () => {
    const { user, workspaces, disk, clock, syncState } = await mount({ withSyncState: true, workspaces: ["Personal"] });
    expect(await screen.findByRole("button", { name: "Guardar" })).toBeInTheDocument();

    // Crear una página y hacer sync inicial
    const side = screen.getByRole("complementary", { name: "Barra lateral" });
    await user.click(within(side).getByRole("button", { name: "Nueva página" }));
    const titleBox = await screen.findByLabelText("Título de la página");
    await user.type(titleBox, "Versión base{Enter}");
    await waitFor(() => expect(screen.getAllByRole("treeitem", { name: "Versión base" }).length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });

    const st = await syncState!.load();
    const list = (await workspaces.list()) as { ok: true; value: { id: string }[] };
    const wsId = list.value[0]!.id;
    const remoteFiles = await readRemoteFiles(disk);
    const pagePath = [...remoteFiles.keys()].find((k) => k.startsWith(`workspaces/${wsId}/data/`) && k.endsWith(".json"))!;
    const remoteJson = JSON.parse(dec.decode(remoteFiles.get(pagePath)!)) as Record<string, unknown>;

    // Cambio remoto
    clock.advance(10_000);
    remoteJson.title = "Versión remota";
    remoteJson.updatedAt = clock.now();
    await putRemoteFiles(disk, {
      base: st!.baseManifest,
      updates: { [pagePath]: enc.encode(stableJson(remoteJson)) },
      updatedAt: clock.now(),
      deviceName: "Tablet",
    });

    // Cambio local concurrente
    clock.advance(5_000);
    await user.clear(titleBox);
    await user.type(titleBox, "Versión local ganadora{Enter}");
    await waitFor(() => expect(screen.getAllByRole("treeitem", { name: "Versión local ganadora" }).length).toBeGreaterThan(0));

    // Spec 018 RF-98/102: solo cambió el título (propiedad) en ambos equipos: se combina sin copia ni aviso
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(async () => expect((await syncState!.load())?.lastSyncAt).not.toBe(st!.lastSyncAt), { timeout: 15_000 });
    expect(screen.queryByRole("region", { name: "Conflictos pendientes" })).toBeNull();
    expect(screen.queryByText(/\(conflicto/i)).toBeNull();
    expect((await syncState!.load())?.pendingConflicts).toEqual([]);
  }, 30_000);
});
