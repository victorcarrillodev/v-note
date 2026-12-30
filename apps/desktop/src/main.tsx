import { createRoot } from "react-dom/client";
import { TauriSystemInfo, tauriAiFetch } from "@vnote/platform-tauri";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { getVersion } from "@tauri-apps/api/app";
import { emit, listen } from "@tauri-apps/api/event";
import { I18nextProvider } from "react-i18next";
import { appError, brand, err, ok, systemClock } from "@vnote/shared";
import { type SqlStore } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { checkForUpdate, type GlobalShortcutService } from "@vnote/modules/settings";
import { type UnsplashFetch } from "@vnote/modules/unsplash";
import { BackupService, BackupWorkerClient, GitHubTokenStore, RestoreSource, BACKUP_DIR_NAME, setBackupPath, type FetchLike } from "@vnote/modules/backup";
import { TauriNotifier } from "./tauriNotifier";
import { TauriCodeRunner } from "./tauriCodeRunner";
import { tauriExportRuntime, tauriChartSaver } from "./tauriExportRuntime";
import { TauriAppConfigStore, TauriAssetStore, TauriFolderPort, TauriKeychain, TauriLinkFetcher, TauriOAuthPort, TauriPersonalDictionaryStore, TauriRollbackStore, TauriSyncStateStore, TauriWindowClose, TauriWorkspaceStorage, type TauriFsPort } from "@vnote/platform-tauri";
import { PersonalDictionary, createAutoCorrectSkipStore, createCompositeGrammarEngine, createLanguageToolEngine, loadSpellSettings, type PrefsLike, type SpellServices } from "@vnote/modules/spellcheck";
import { SpellcheckProvider } from "@vnote/modules/spellcheck/ui";
import { loadLinkSettings } from "@vnote/modules/weblinks";
import { WeblinksProvider } from "@vnote/modules/weblinks/ui";
import { createRemoteCharts } from "@vnote/modules/charts";
import { ChartsProvider, type ChartsServices } from "@vnote/modules/charts/ui";
import { createRemoteSpellClient } from "@vnote/platform-web";
import { App, createBrowserRunner, LocalStoragePreferences, PageEditor, QuickCaptureView, ReminderCenter, ReminderPopup, SyncedAppearance, createI18n, hideSplash } from "@vnote/modules/shell/ui";
import "@vnote/shared/design/app.css";

const fetchLike: FetchLike = (url, init) => fetch(url, init as RequestInit);
const unsplashFetch: UnsplashFetch = (url, init) => fetch(url, init as RequestInit);

const toB64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/**
 * Almacén local de estado/rollback/diccionario en disco vía Tauri (`<app_data_dir>/state/`).
 * Evita el tope de ~5 MB de `localStorage` y migra transparentemente cualquier dato previo guardado ahí.
 */
function createDesktopFsPort(prefix = "vnote:syncfs:"): TauriFsPort {
  const mem = new Map<string, Uint8Array>();
  return {
    async readFile(path) {
      try {
        const disk = await invoke<string | null>("state_fs_read", { path });
        if (disk !== null && disk !== undefined) return fromB64(disk);
      } catch {
        const hit = mem.get(path);
        if (hit) return new Uint8Array(hit);
      }
      // Migración única desde localStorage (versiones anteriores).
      try {
        const legacy = localStorage.getItem(prefix + path);
        if (legacy !== null) {
          const bytes = fromB64(legacy);
          await invoke("state_fs_write", { path, data: legacy }).catch(() => {});
          try { localStorage.removeItem(prefix + path); } catch { /* ignorar */ }
          mem.set(path, new Uint8Array(bytes));
          return bytes;
        }
      } catch { /* sin localStorage */ }
      const hit = mem.get(path);
      return hit ? new Uint8Array(hit) : null;
    },
    async writeFile(path, bytes) {
      const copy = new Uint8Array(bytes);
      mem.set(path, copy);
      await invoke("state_fs_write", { path, data: toB64(copy) });
    },
    async renameFile(from, to) {
      const hit = mem.get(from);
      if (hit) { mem.set(to, hit); mem.delete(from); }
      await invoke("state_fs_rename", { from, to });
    },
    async removeFile(path) {
      mem.delete(path);
      await invoke("state_fs_remove", { path });
      try { localStorage.removeItem(prefix + path); } catch { /* ignorar */ }
    },
  };
}

/** Gráficas: guardado nativo en Descargas y cálculo de tablas grandes en un worker (sin worker se calcula en el hilo actual). */
function chartServices(): ChartsServices {
  const saver = tauriChartSaver(invoke);
  if (typeof Worker === "undefined") return { saver };
  try { return { saver, compute: createRemoteCharts(new Worker(new URL("./chart.worker.ts", import.meta.url), { type: "module" }) as never) }; } catch { return { saver }; }
}

/** Corrector ortográfico: motor en un worker y diccionario personal en un archivo local. Sin worker no hay corrector. */
async function spellServices(fs: TauriFsPort, prefs: PrefsLike): Promise<SpellServices | null> {
  if (typeof Worker === "undefined") return null;
  try {
    const personal = new PersonalDictionary(new TauriPersonalDictionaryStore(fs));
    await personal.load();
    const remote = createRemoteSpellClient(new Worker(new URL("./spell.worker.ts", import.meta.url), { type: "module" }) as never);
    const grammarEngine = createCompositeGrammarEngine(
      remote.grammar,
      createLanguageToolEngine({ fetch: fetchLike as never, isEnabled: () => loadSpellSettings(prefs).cloudGrammar === true }),
    );
    return { engine: remote.engine, grammarEngine, personal, settings: () => loadSpellSettings(prefs), autoCorrectSkip: createAutoCorrectSkipStore(prefs) };
  } catch { return null; }
}

/** Un solo worker de respaldo por aplicación; si el entorno no soporta workers, el servicio trabaja en el hilo principal. */
let backupWorker: BackupWorkerClient | undefined;
function backupWorkerClient(): BackupWorkerClient | undefined {
  if (backupWorker || typeof Worker === "undefined") return backupWorker;
  try { backupWorker = new BackupWorkerClient(new Worker(new URL("./backup.worker.ts", import.meta.url), { type: "module" }) as never); } catch { /* sin worker */ }
  return backupWorker;
}

async function start() {
  document.title = brand.name;
  void getCurrentWindow().setTitle(brand.name).catch(() => {});
  const storage = await TauriWorkspaceStorage.create(invoke);
  const workspaces = new WorkspaceManager(new TauriAppConfigStore(invoke), storage, systemClock);
  const keychain = new TauriKeychain(invoke, brand.appId);
  const assetsFor = (location: string) => new TauriAssetStore(invoke, storage.assetsDir(location));
  const onTick = (cb: () => void) => {
    const handler = () => { document.documentElement.dataset.ticks = String(Number(document.documentElement.dataset.ticks ?? "0") + 1); cb(); };
    const offs = Promise.all([listen("vnote://tick", handler), listen("vnote://resume", handler)]);
    return () => void offs.then((fns) => fns.forEach((off) => off()));
  };
  const backup = {
    platform: "desktop" as const,
    assetsFor,
    createService: (ws: { id: string; name: string; location: string }, store: SqlStore) =>
      new BackupService({ store, assets: assetsFor(ws.location), clock: systemClock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: fetchLike, ...(backupWorkerClient() ? { worker: backupWorkerClient()! } : {}) }),
    createRestoreSource: () => new RestoreSource({ fetch: fetchLike }),
    onTick,
  };
  const preferences = new LocalStoragePreferences();
  // Título de la ventana nativa: el nombre del producto (configuración de marca).
  void getCurrentWindow().setTitle(brand.name).catch(() => {});
  const i18n = await createI18n(preferences.get("language") === "en" ? "en" : undefined);

  // Ventana mínima de captura rápida (RF-13): la abre el atajo global, la bandeja o `--capture`.
  if (new URLSearchParams(window.location.search).has("capture")) {
    hideSplash();
    document.title = i18n.t("capture.title");
    const close = () => void getCurrentWindow().close().catch(() => {});
    createRoot(document.getElementById("root")!).render(
      <I18nextProvider i18n={i18n}>
        <SyncedAppearance preferences={preferences}><QuickCaptureView manager={workspaces} clock={systemClock} onClose={close} onSaved={(id) => { void emit("vnote://captured", id).finally(close); }} /></SyncedAppearance>
      </I18nextProvider>,
    );
    return;
  }

  // Ventana pequeña de recordatorio (RF-11): Abrir, Hecho y Posponer sobre la tarea indicada en la dirección.
  const query = new URLSearchParams(window.location.search);
  if (query.has("reminder")) {
    const ws = query.get("ws") ?? "", page = query.get("page") ?? "", task = query.get("task") ?? "";
    const center = new ReminderCenter({ workspaces, clock: systemClock, notifier: new TauriNotifier(), nowLocal: () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) });
    hideSplash();
    document.title = i18n.t("reminders.title");
    const close = () => void getCurrentWindow().close().catch(() => {});
    createRoot(document.getElementById("root")!).render(
      <I18nextProvider i18n={i18n}>
        <SyncedAppearance preferences={preferences}><ReminderPopup title={query.get("title") ?? ""} when={query.get("when") ?? ""} onClose={close}
          onOpen={() => invoke("open_task", { workspaceId: ws, pageId: page })}
          onDone={() => center.complete(ws, task)}
          onSnooze={(o) => center.snooze(ws, task, o)} /></SyncedAppearance>
      </I18nextProvider>,
    );
    return;
  }

  const globalShortcut = {
    service: {
      async set(combo) {
        try { await invoke("capture_shortcut_set", { combo }); return ok(undefined); }
        catch (e) { return err(appError("STORAGE", String(e))); }
      },
    } satisfies GlobalShortcutService,
    command: `"${await invoke<string>("exe_path").catch(() => brand.name)}" --capture`,
  };
  const onCaptured = (cb: (workspaceId: string) => void) => {
    const off = listen<string>("vnote://captured", (e) => cb(e.payload));
    return () => void off.then((fn) => fn());
  };
  setBackupPath(await invoke<string>("default_backup_folder", { name: BACKUP_DIR_NAME }).catch(() => null));
  const desktopFs = createDesktopFsPort();
  const syncState = new TauriSyncStateStore(desktopFs);
  const rollback = new TauriRollbackStore(desktopFs);
  const windowClose = new TauriWindowClose(getCurrentWindow());
  const spell = await spellServices(desktopFs, preferences);
  const charts = chartServices();
  const weblinks = {
    fetcher: new TauriLinkFetcher(invoke),
    settings: () => loadLinkSettings(preferences),
    openUrl: (url: string) => void invoke("open_web_url", { url }).catch(() => {}),
  };
  const systemInfo = new TauriSystemInfo(invoke, brand.name);
  const sysInfo = await systemInfo.read().catch(() => null);
  const osPrefix = sysInfo?.os.toLowerCase().split(" ")[0] ?? "";
  const deviceName = osPrefix === "windows" ? "Windows" : osPrefix === "macos" ? "macOS" : osPrefix === "linux" ? "Linux" : "Equipo";
  createRoot(document.getElementById("root")!).render(
    <I18nextProvider i18n={i18n}>
      <SpellcheckProvider value={spell}>
      <ChartsProvider value={charts}>
      <WeblinksProvider value={weblinks}>
      <App services={{ systemInfo, workspaces, clock: systemClock, codeRunner: new TauriCodeRunner(invoke, createBrowserRunner()), backup, unifiedBackup: { keychain, fetch: fetchLike, syncState, rollback, deviceName, folderPort: (path: string) => new TauriFolderPort(invoke, path), pickFolder: () => invoke<string | null>("pick_backup_folder"), restoreFolder: (path: string) => invoke<boolean>("restore_backup_folder", { path }).catch(() => false), oauth: new TauriOAuthPort(invoke), openAuthUrl: (url: string) => void invoke("open_oauth_url", { url }).catch(() => {}) }, windowClose, unsplash: { platform: "desktop", keychain, fetch: unsplashFetch }, assistant: { platform: "desktop", keychain, fetch: tauriAiFetch(invoke) }, exporter: { assetsFor, runtime: tauriExportRuntime(invoke) }, reminders: { notifier: new TauriNotifier(), onTick }, updates: { check: async () => { const r = await checkForUpdate({ fetch: fetchLike as never, repo: brand.updateRepo, current: await getVersion() }); return r.ok ? r.value : { available: false as const }; }, openDownload: (url) => void invoke("open_release_url", { url }).catch(() => {}) }, pickFolder: async () => { const r = await openDialog({ directory: true, multiple: false }); return typeof r === "string" ? r : null; }, openExternal: (url) => void invoke("open_unsplash_url", { url }).catch(() => {}), revealLocation: (location) => void invoke("reveal_path", { path: location }).catch(() => {}), globalShortcut, onCaptured, onOpenTask: (cb) => { const off = listen<{ workspaceId: string; pageId: string }>("vnote://open-task", (e) => cb(e.payload)); return () => void off.then((f) => f()); } }} preferences={preferences} renderPageBody={(id, controller, ws) => <PageEditor controller={controller} pageId={id} assets={assetsFor(ws.location)} />} />
      </WeblinksProvider>
      </ChartsProvider>
      </SpellcheckProvider>
    </I18nextProvider>,
  );
}
void start();
