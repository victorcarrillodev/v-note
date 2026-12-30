import { createRoot } from "react-dom/client";
import { WebSystemInfo } from "@vnote/platform-web";
import { version } from "../package.json";
import { I18nextProvider } from "react-i18next";
import { MemoryKeychain, brand, systemClock } from "@vnote/shared";
import { type SqlStore } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { type UnsplashFetch } from "@vnote/modules/unsplash";
import { BackupService, BackupWorkerClient, GitHubTokenStore, RestoreSource, type FetchLike } from "@vnote/modules/backup";
import { LazyAssetStore, LocalStorageConfigStore, OpfsAssetStore, WebInstanceLock, WebPersonalDictionaryStore, WebRollbackStore, WebSyncStateStore, WebWindowClose, WebWorkspaceStorage, createRemoteSpellClient, type DirLike } from "@vnote/platform-web";
import { PersonalDictionary, createAutoCorrectSkipStore, createCompositeGrammarEngine, createLanguageToolEngine, loadSpellSettings, type PrefsLike, type SpellServices } from "@vnote/modules/spellcheck";
import { SpellcheckProvider } from "@vnote/modules/spellcheck/ui";
import { createRemoteCharts } from "@vnote/modules/charts";
import { ChartsProvider, type ChartsServices } from "@vnote/modules/charts/ui";
import { App, LocalStoragePreferences, PageEditor, WebNotifier, createI18n, webExportRuntime } from "@vnote/modules/shell/ui";
import "@vnote/shared/design/app.css";

const fetchLike: FetchLike = (url, init) => fetch(url, init as RequestInit);
const unsplashFetch: UnsplashFetch = (url, init) => fetch(url, init as RequestInit);

/** Un solo worker de respaldo por aplicación; si el entorno no soporta workers, el servicio trabaja en el hilo principal. */
let backupWorker: BackupWorkerClient | undefined;
function backupWorkerClient(): BackupWorkerClient | undefined {
  if (backupWorker || typeof Worker === "undefined") return backupWorker;
  try { backupWorker = new BackupWorkerClient(new Worker(new URL("./backup.worker.ts", import.meta.url), { type: "module" }) as never); } catch { /* sin worker */ }
  return backupWorker;
}

/** Adjuntos del espacio en su propia carpeta de OPFS. */
const assetsFor = (location: string) =>
  new LazyAssetStore(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(`assets-${location.replace(/[^a-zA-Z0-9]+/g, "_")}`, { create: true });
    return new OpfsAssetStore(dir as unknown as ConstructorParameters<typeof OpfsAssetStore>[0]);
  });

/** Corrector ortográfico: motor en un worker y diccionario personal en el navegador. Sin worker no hay corrector. */
async function spellServices(prefs: PrefsLike): Promise<SpellServices | null> {
  if (typeof Worker === "undefined") return null;
  try {
    const personal = new PersonalDictionary(new WebPersonalDictionaryStore());
    await personal.load();
    const remote = createRemoteSpellClient(new Worker(new URL("./spell.worker.ts", import.meta.url), { type: "module" }) as never);
    const grammarEngine = createCompositeGrammarEngine(
      remote.grammar,
      createLanguageToolEngine({ fetch: fetchLike as never, isEnabled: () => loadSpellSettings(prefs).cloudGrammar === true }),
    );
    return { engine: remote.engine, grammarEngine, personal, settings: () => loadSpellSettings(prefs), autoCorrectSkip: createAutoCorrectSkipStore(prefs) };
  } catch { return null; }
}

/** Gráficas: el cálculo de tablas grandes va a un worker; sin worker se calcula en el hilo actual. */
function chartServices(): ChartsServices {
  if (typeof Worker === "undefined") return {};
  try { return { compute: createRemoteCharts(new Worker(new URL("./chart.worker.ts", import.meta.url), { type: "module" }) as never) }; } catch { return {}; }
}

// El tic es de un minuto; `?vnote-tick=<ms>` solo lo acelera para las pruebas automáticas.
const tickMs = (() => { const v = Number(new URLSearchParams(location.search).get("vnote-tick")); return Number.isFinite(v) && v >= 100 ? v : 60_000; })();

async function start() {
  document.title = brand.name;
  const storage = new WebWorkspaceStorage(() => new Worker(new URL("../../../packages/platform-web/src/assets/opfsWorker.ts", import.meta.url), { type: "module" }));
  const workspaces = new WorkspaceManager(new LocalStorageConfigStore(), storage, systemClock);
  // En la web el token vive solo en memoria (no hay llavero): hay que reconectar al reabrir la app.
  const keychain = new MemoryKeychain();
  const backup = {
    platform: "web" as const,
    assetsFor,
    createService: (ws: { id: string; name: string; location: string }, store: SqlStore) =>
      new BackupService({ store, assets: assetsFor(ws.location), clock: systemClock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: fetchLike, ...(backupWorkerClient() ? { worker: backupWorkerClient()! } : {}) }),
    createRestoreSource: () => new RestoreSource({ fetch: fetchLike }),
    onTick: (cb: () => void) => { const t = setInterval(cb, 60_000); return () => clearInterval(t); },
  };
  const preferences = new LocalStoragePreferences();
  const spell = await spellServices(preferences);
  const i18n = await createI18n(preferences.get("language") === "en" ? "en" : undefined);
  const syncState = new WebSyncStateStore();
  const rollback = new WebRollbackStore(async () => {
    const root = await navigator.storage.getDirectory();
    return root.getDirectoryHandle("vnote-rollbacks", { create: true }) as unknown as DirLike;
  });
  const windowClose = new WebWindowClose();
  const charts = chartServices();
  createRoot(document.getElementById("root")!).render(
    <I18nextProvider i18n={i18n}>
      <SpellcheckProvider value={spell}>
      <ChartsProvider value={charts}>
      <App services={{ systemInfo: new WebSystemInfo(brand.name, version), workspaces, clock: systemClock, backup, unifiedBackup: { keychain, fetch: fetchLike, syncState, rollback }, windowClose, unsplash: { platform: "web", keychain, fetch: unsplashFetch }, assistant: { platform: "web", keychain, fetch: (url, init) => fetch(url, init) }, exporter: { assetsFor, runtime: webExportRuntime }, instanceLock: new WebInstanceLock(), reminders: { notifier: new WebNotifier(), onTick: (cb) => { const t = setInterval(cb, tickMs); return () => clearInterval(t); } } }} preferences={preferences} renderPageBody={(id, controller, ws) => <PageEditor controller={controller} pageId={id} assets={assetsFor(ws.location)} />} />
      </ChartsProvider>
      </SpellcheckProvider>
    </I18nextProvider>,
  );
}
void start();
