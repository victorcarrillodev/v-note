import { coreText } from "@vnote/shared/i18n";
import { UpdateNotice } from "./UpdateNotice";
import { Button, Dialog, InlineAlert, isPaletteId } from "@vnote/shared/design";
import { ImportView } from "@vnote/modules/import/ui";
import { GlobalShortcutProvider, useGlobalShortcut } from "@vnote/modules/capture/ui";
import { indexPendingPdfs } from "@vnote/modules/content/ui";
import { QuickCaptureView } from "@vnote/modules/capture/ui";
import { GraphView } from "@vnote/modules/graph/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { PageNode } from "@vnote/modules/content";
import { type InstanceLockHandle } from "@vnote/modules/content";
import { type Workspace } from "@vnote/modules/workspaces";
import {
  AppBackupService,
  UnifiedBackupController,
  applyDeferredPage,
  applyRemoteSync,
  createDestination,
  exportManualSnapshot,
  importManualSnapshot,
  inspectDestination,
  listRemoteRevisions,
  resolveInitialSync,
  restoreAllFromBackup,
  restoreFromRevision,
  restoreLatestRollback,
  splitUnifiedBackup,
  type ActiveEditorGuard,
  type ApplyRemoteSyncResult,
  type BackupService,
  type BaseManifestStore,
  type ConflictRecord,
  type DeferredRemotePage,
  type InitialSyncStrategy,
  type PortablePreferenceKey,
  type RemotePullSummary,
  type RestoreSource,
  type RollbackMeta,
  type SyncedBaseManifest,
  type UnifiedBackupStatus,
} from "@vnote/modules/backup";
import { AppServicesProvider, useServices, type AppServices } from "./services";
import { UnsplashProvider } from "@vnote/modules/unsplash/ui";
import { ReviewView } from "@vnote/modules/flashcards/ui";
import { PageBody } from "@vnote/modules/editor/ui";
import { PageZoom } from "@vnote/modules/editor/ui";
import { PageStyleScope } from "@vnote/modules/editor/ui";
import { AppErrorBoundary } from "@vnote/shared/feedback";
import { ToastProvider } from "@vnote/shared/feedback";
import { AppShell } from "@vnote/modules/settings/ui";
import { AppHeader } from "../layout/AppHeader";
import { applyAppearance, applyTheme, loadAppearance, parseThemeMode, saveStatusStore, useStorageSync } from "@vnote/modules/settings/ui";
import { WelcomeScreen } from "@vnote/modules/settings/ui";
import { loadGuideShots, seedGuideWorkspace, WelcomeModal } from "@vnote/modules/guide/ui";
import { WorkspaceSwitcher } from "../sidebar/WorkspaceSwitcher";
import { SidebarLinks } from "../sidebar/SidebarLinks";
import { useDensity, rowHeightFor } from "@vnote/shared/design";
import { installInputModality } from "@vnote/shared/design";
import { detectPlatform } from "@vnote/shared/design";
import { formatCombo, toAriaShortcut } from "@vnote/modules/settings/ui";
import { ThemeProvider, useTheme, type PreferenceStore } from "@vnote/modules/settings/ui";
import { CommandPalette, type PaletteAction } from "@vnote/modules/palette/ui";
import { DatabasePage } from "@vnote/modules/editor/ui";
import { ReminderCenter } from "@vnote/modules/reminders/ui";
import { RemindersView } from "@vnote/modules/reminders/ui";
import { SettingsPanel } from "../settings/SettingsView";
import { loadBindings } from "@vnote/modules/settings/ui";
import { gcAssets } from "@vnote/modules/content";
import { comboFromEvent } from "@vnote/modules/settings";
import { Sidebar } from "../sidebar/Sidebar";
import { WorkspaceAssetsContext } from "@vnote/modules/workspaces/ui";
import { PageHeader } from "@vnote/modules/editor/ui";
import { ExportDialog } from "@vnote/modules/editor/ui";
import { TrashView } from "@vnote/modules/content/ui";
import { TagsView } from "@vnote/modules/tags/ui";
import { useSpellcheckServices } from "@vnote/modules/spellcheck/ui";
import { EmptyState } from "@vnote/shared/feedback";
import { WorkspaceManagerView } from "@vnote/modules/workspaces/ui";
import { WorkspaceController } from "@vnote/modules/editor/ui";
import { BackupPanel, ConflictNotice, RestoreAllPanel, RestoreWizard, SyncStatusBadge, UnifiedBackupPanel, destinationIdentityKey, loadUnifiedConfig, saveUnifiedConfig } from "@vnote/modules/backup/ui";
import { GENERATE_CARDS_EVENT } from "@vnote/modules/editor/ui";
import { RunnerProvider } from "@vnote/modules/runner/ui";
import { createBrowserRunner } from "@vnote/modules/runner/ui";
import { useWorkspace } from "@vnote/modules/editor/ui";
import { hideSplash } from "./splash";

type View = "loading" | "page" | "trash" | "workspaces" | "backup" | "restore" | "restoreAll" | "locked" | "reminders" | "graph" | "import" | "tags" | "review";
type Opened = { workspace: Workspace; controller: WorkspaceController };

const TRACKED_PORTABLE_PREF_KEYS = new Set([
  "theme",
  "accent",
  "lang",
  "language",
  "font",
  "density",
  "editorPrefs",
  "unsplashEnabled",
  "unsplash.enabled",
]);

function readPortablePreferences(preferences: PreferenceStore): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const theme = preferences.get("theme");
  if (theme !== null) out.theme = theme;
  const accent = preferences.get("accent");
  if (accent !== null) out.accent = accent;
  const lang = preferences.get("language") ?? preferences.get("lang");
  if (lang !== null) out.lang = lang;
  const font = preferences.get("font");
  if (font !== null) out.font = font;
  const density = preferences.get("density");
  if (density !== null) out.density = density;
  const editorPrefs = preferences.get("editorPrefs");
  if (editorPrefs !== null) {
    try { out.editorPrefs = JSON.parse(editorPrefs); } catch { out.editorPrefs = editorPrefs; }
  }
  const unsplash = preferences.get("unsplashEnabled") ?? preferences.get("unsplash.enabled");
  if (unsplash !== null) out.unsplashEnabled = unsplash === "1" || unsplash === "true";
  return out;
}

function isValidThemeValue(value: unknown): value is string {
  return typeof value === "string" && (value === "system" || value === "light" || value === "dark" || isPaletteId(value));
}

function normalizeLang(value: unknown): "es-MX" | "en" | null {
  if (value === "en") return "en";
  if (value === "es" || value === "es-MX") return "es-MX";
  return null;
}

function dispatchStoragePreference(key: string, value: string | null): void {
  if (typeof window === "undefined" || typeof StorageEvent !== "function") return;
  try {
    window.dispatchEvent(new StorageEvent("storage", { key: `vnote:${key}`, newValue: value }));
  } catch {
    // Entornos sin soporte completo de StorageEvent
  }
}

export type AppProps = {
  services: AppServices;
  preferences: PreferenceStore;
  /** El cascarón inyecta aquí el cuerpo de la página (el editor de bloques). */
  renderPageBody?: (pageId: string, controller: WorkspaceController, workspace: Workspace) => ReactNode;
};

/** Preferencia local (no se sincroniza) con el último espacio abierto. */
const LAST_WORKSPACE_KEY = "lastWorkspace";
/** Espacio que se abre sin que nadie lo elija: el último usado; si ya no existe, el predeterminado o el primero. */
function startWorkspace<W extends { id: string; isCaptureDefault: boolean }>(list: readonly W[], last: string | null): W {
  return list.find((w) => w.id === last) ?? list.find((w) => w.isCaptureDefault) ?? list[0]!;
}

export function App({ services, preferences, renderPageBody }: AppProps) {
  // Ejecutor de código: el que indique el cascarón, o el de siempre (un Worker creado a demanda). `null` = sin ejecución.
  const runner = useMemo(() => (services.codeRunner !== undefined ? services.codeRunner : createBrowserRunner()), [services.codeRunner]);
  useEffect(() => () => { if (services.codeRunner === undefined) (runner as { dispose?: () => void } | null)?.dispose?.(); }, [runner, services.codeRunner]);
  const onPortablePrefSetRef = useRef<((key: string) => void) | null>(null);
  const trackedPreferences = useMemo<PreferenceStore>(() => ({
    get: (key) => preferences.get(key),
    set: (key, value) => {
      const res = preferences.set(key, value);
      if (TRACKED_PORTABLE_PREF_KEYS.has(key)) onPortablePrefSetRef.current?.(key);
      return res;
    },
  }), [preferences]);

  const body = (
    <ToastProvider><AppErrorBoundary><Main renderPageBody={renderPageBody} preferences={trackedPreferences} onPortablePrefSetRef={onPortablePrefSetRef} /></AppErrorBoundary></ToastProvider>
  );
  return (
    <ThemeProvider preferences={trackedPreferences}>
      <AppServicesProvider services={services}>
        <UnsplashProvider runtime={services.unsplash} preferences={trackedPreferences}>
          {runner ? <RunnerProvider value={runner}>{body}</RunnerProvider> : body}
        </UnsplashProvider>
      </AppServicesProvider>
    </ThemeProvider>
  );
}

function Main({
  renderPageBody,
  preferences,
  onPortablePrefSetRef,
}: {
  renderPageBody: AppProps["renderPageBody"];
  preferences: PreferenceStore;
  onPortablePrefSetRef: MutableRefObject<((key: string) => void) | null>;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { workspaces, clock, backup, unifiedBackup, updates, exporter, pickFolder, onOpenTask, revealLocation, instanceLock, reminders, globalShortcut, onCaptured } = useServices();
  const spell = useSpellcheckServices();
  const personalDictionaryHooks = useMemo(() => (spell ? { onPersonalDictionaryApplied: (words: string[]) => spell.personal.replaceAll(words) } : {}), [spell]);
  const [view, setView] = useState<View>("loading");
  // La pantalla de carga se quita solo cuando la app ya puede usarse (sale de "loading").
  useEffect(() => { if (view !== "loading") hideSplash(); }, [view]);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [noWorkspaces, setNoWorkspaces] = useState(false);
  const [workspacesVersion, setWorkspacesVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const shortcutState = useGlobalShortcut(globalShortcut?.service, preferences, globalShortcut?.command ?? "");
  const viewRef = useRef(view);
  viewRef.current = view;
  const openedRef = useRef(opened);
  openedRef.current = opened;
  const suppressPrefNotifyRef = useRef(false);
  const conflictNoticeRef = useRef<HTMLDivElement>(null);
  const deferredPagesRef = useRef<DeferredRemotePage[]>([]);
  const flushingDeferredRef = useRef(false);
  const tRef = useRef(t);
  tRef.current = t;

  // Un solo editor por espacio (CL-22): el bloqueo se toma al abrir y se conserva mientras esta ventana viva.
  const locks = useRef(new Map<string, InstanceLockHandle>());
  const [lockedId, setLockedId] = useState<string | null>(null);
  const ensureLock = useCallback(async (id: string): Promise<boolean> => {
    if (!instanceLock || locks.current.has(id)) return true;
    const h = await instanceLock.acquire(`workspace:${id}`).catch(() => null);
    if (!h) return false;
    locks.current.set(id, h);
    return true;
  }, [instanceLock]);

  // Centro de recordatorios: revisa todos los espacios en cada tic y arma el resumen global (RF-11, RF-12)
  const center = useMemo(() => {
    if (!reminders) return null;
    const nowLocal = reminders.nowLocal ?? (() => { const d = new Date(clock.now()); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; });
    return new ReminderCenter({ workspaces, clock, notifier: reminders.notifier, nowLocal });
  }, [reminders, workspaces, clock]);
  useEffect(() => (center && reminders ? reminders.onTick(() => void center.tick()) : undefined), [center, reminders]);

  // Guardia de edición activa (RF-3.4, CL-5): protege la página abierta mientras tenga el foco o cambios sin guardar.
  const isPageActivelyEdited = useCallback((wsId: string, pageId: string): boolean => {
    if (viewRef.current !== "page") return false;
    const cur = openedRef.current;
    if (!cur || cur.workspace.id !== wsId) return false;
    if (cur.controller.getSnapshot().selectedId !== pageId) return false;
    const inEditorArea = typeof document !== "undefined" && Boolean(document.getElementById("contenido")?.contains(document.activeElement));
    const hasUnsaved = saveStatusStore.getSnapshot().kind === "saving";
    return inEditorArea || hasUnsaved;
  }, []);

  const editorGuard = useMemo<ActiveEditorGuard>(() => ({
    isPageActivelyEdited,
    hasUnsavedEdits: (wsId, pageId) => isPageActivelyEdited(wsId, pageId) && saveStatusStore.getSnapshot().kind === "saving",
  }), [isPageActivelyEdited]);

  const applyRemotePreferences = useCallback((prefs: Partial<Record<PortablePreferenceKey, unknown>>) => {
    suppressPrefNotifyRef.current = true;
    try {
      const changedKeys: string[] = [];
      if (isValidThemeValue(prefs.theme)) {
        theme.setMode(parseThemeMode(prefs.theme));
        const systemDark = (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) || false;
        applyTheme(document.documentElement, prefs.theme, systemDark);
        changedKeys.push("theme");
      }
      if (typeof prefs.accent === "string") {
        preferences.set("accent", prefs.accent);
        changedKeys.push("accent");
      }
      if (typeof prefs.font === "string" && ["sans", "serif", "mono"].includes(prefs.font)) {
        preferences.set("font", prefs.font);
        changedKeys.push("font");
      }
      if (typeof prefs.density === "string" && ["comfortable", "compact"].includes(prefs.density)) {
        preferences.set("density", prefs.density);
        changedKeys.push("density");
      }
      if (changedKeys.includes("font") || changedKeys.includes("density")) {
        applyAppearance(document.documentElement, loadAppearance(preferences));
      }
      const nextLang = normalizeLang(prefs.lang);
      if (nextLang) {
        preferences.set("language", nextLang);
        preferences.set("lang", nextLang);
        void i18n.changeLanguage(nextLang);
        changedKeys.push("language");
      }
      if (prefs.editorPrefs !== undefined) {
        preferences.set("editorPrefs", typeof prefs.editorPrefs === "string" ? prefs.editorPrefs : JSON.stringify(prefs.editorPrefs));
        changedKeys.push("editorPrefs");
      }
      if (typeof prefs.unsplashEnabled === "boolean") {
        preferences.set("unsplash.enabled", prefs.unsplashEnabled ? "1" : "0");
        preferences.set("unsplashEnabled", String(prefs.unsplashEnabled));
        changedKeys.push("unsplash.enabled");
      }
      for (const key of changedKeys) {
        dispatchStoragePreference(key, preferences.get(key));
      }
    } finally {
      suppressPrefNotifyRef.current = false;
    }
  }, [theme, preferences, i18n]);
  const applyRemotePreferencesRef = useRef(applyRemotePreferences);
  applyRemotePreferencesRef.current = applyRemotePreferences;

  const handleRemoteAppliedRef = useRef<(result: ApplyRemoteSyncResult) => Promise<void>>(async () => {});

  // Respaldo unificado: un controlador por aplicación; cada escritura en cualquier espacio avisa para el modo continuo.
  /** Destino según la configuración vigente (se lee de las preferencias en cada uso, para respetar cambios al instante). */
  const configuredDestination = useCallback(() => {
    if (!unifiedBackup) return Promise.resolve({ ok: false as const, error: { kind: "INVALID" as const, message: "", retryable: false } });
    return createDestination(loadUnifiedConfig(preferences).destination, {
      fetch: unifiedBackup.fetch, keychain: unifiedBackup.keychain,
      folderPort: () => { const path = loadUnifiedConfig(preferences).folderPath; return path && unifiedBackup.folderPort ? unifiedBackup.folderPort(path) : null; },
    });
  }, [unifiedBackup, preferences]);
  const appBackupService = useMemo(() => {
    if (!unifiedBackup || !backup) return null;
    const BASE_MANIFEST_KEY = "backup_base_manifest";
    const manifestStore: BaseManifestStore = {
      load: () => {
        try {
          const raw = preferences.get(BASE_MANIFEST_KEY);
          if (!raw) return null;
          const parsed = JSON.parse(raw) as { key?: string; manifest?: SyncedBaseManifest };
          if (parsed?.key !== destinationIdentityKey(loadUnifiedConfig(preferences))) return null;
          return parsed.manifest ?? null;
        } catch {
          return null;
        }
      },
      save: (manifest) => {
        if (!manifest) {
          preferences.set(BASE_MANIFEST_KEY, "");
          return;
        }
        preferences.set(
          BASE_MANIFEST_KEY,
          JSON.stringify({ key: destinationIdentityKey(loadUnifiedConfig(preferences)), manifest }),
        );
      },
    };
    return new AppBackupService({
      workspaces,
      assetsFor: backup.assetsFor,
      clock,
      manifestStore,
      portablePreferences: () => readPortablePreferences(preferences),
      ...(spell ? { personalDictionary: () => spell.personal.list() } : {}),
      onRemotePreferences: (prefs) => applyRemotePreferencesRef.current(prefs),
    });
  }, [unifiedBackup, backup, workspaces, clock, preferences, spell]);

  const unified = useMemo(() => {
    if (!unifiedBackup || !backup || !appBackupService) return null;
    return new UnifiedBackupController({
      service: appBackupService,
      clock,
      destination: configuredDestination,
      isActive: () => document.visibilityState !== "hidden",
      ...(unifiedBackup.syncState
        ? {
            bidirectional: {
              syncState: unifiedBackup.syncState,
              buildLocalState: (o) => appBackupService.buildLocalState(o),
              buildManifestV4: (f, p, o) => appBackupService.buildManifestV4(f, p, o),
              applyRemote: async (plan) => {
                const res = await applyRemoteSync(
                  {
                    workspaces,
                    assetsFor: backup.assetsFor,
                    activeWorkspaceId: openedRef.current?.workspace.id ?? null,
                    editorGuard,
                    onPreferencesApplied: (prefs) => applyRemotePreferencesRef.current(prefs),
                    ...personalDictionaryHooks,
                  },
                  plan,
                );
                if (!res.ok) throw new Error(res.error.message);
                await handleRemoteAppliedRef.current(res.value);
                return res.value;
              },
            },
          }
        : {}),
    });
  }, [unifiedBackup, backup, appBackupService, workspaces, clock, configuredDestination, editorGuard]);

  useEffect(() => {
    onPortablePrefSetRef.current = () => {
      if (!suppressPrefNotifyRef.current) unified?.notifyPreferencesChange();
    };
    return () => { onPortablePrefSetRef.current = null; };
  }, [unified, onPortablePrefSetRef]);

  const [syncStatus, setSyncStatus] = useState<UnifiedBackupStatus>({ state: "idle", lastSyncAt: null });
  const [persistedConflicts, setPersistedConflicts] = useState<ConflictRecord[]>([]);
  const [dismissedConflictIds, setDismissedConflictIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (!unified) {
      setSyncStatus({ state: "idle", lastSyncAt: null });
      setPersistedConflicts([]);
      return;
    }
    setSyncStatus(unified.status());
    const offStatus = unified.onStatus((s) => {
      setSyncStatus(s);
      if (s.pendingConflicts) {
        setPersistedConflicts(s.pendingConflicts);
        setDismissedConflictIds(new Set());
      }
    });
    let alive = true;
    void unifiedBackup?.syncState?.load().then((st) => {
      if (alive && st?.pendingConflicts) setPersistedConflicts(st.pendingConflicts);
    });

    const saved = loadUnifiedConfig(preferences);
    unified.setContinuous(saved.continuous);
    const offWrites = workspaces.onWrite((id) => unified.notifyChange(id));
    const onFocus = () => { void unified.onWindowFocus(); };
    const onOnline = () => { void unified.notifyOnline(); };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void unified.onWindowFocus();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    if (saved.folderPath && unifiedBackup?.restoreFolder) {
      void unifiedBackup.restoreFolder(saved.folderPath).then((ok) => {
        if (ok) unified.destinationChanged();
        if (saved.continuous) void unified.onAppStart();
      });
    } else {
      void unified.onAppStart();
    }

    return () => {
      alive = false;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
      offWrites();
      offStatus();
      unified.dispose();
    };
  }, [unified, unifiedBackup, workspaces, preferences]);
  const restoreAll = useCallback(async () => {
    if (!backup) return { error: t("backupAll.unavailable") };
    const dest = await configuredDestination();
    if (!dest.ok) return { error: coreText(dest.error.message) };
    const files = await dest.value.downloadAll();
    if (!files.ok) return { error: coreText(files.error.message) };
    const r = await restoreAllFromBackup(workspaces, backup.assetsFor, files.value);
    if (!r.ok) return { error: coreText(r.error.message) };
    if (spell && r.value.personalDictionary.length > 0) await spell.personal.importText(r.value.personalDictionary.join("\n")); // se une a lo local
    setWorkspacesVersion((v) => v + 1);
    const cur = openedRef.current;
    if (cur) {
      await cur.controller.notifyRemoteChanges();
    } else if (r.value.restored.length > 0) {
      setNoWorkspaces(false);
    }
    return { restored: r.value.restored.length, failed: r.value.failed };
  }, [backup, configuredDestination, workspaces, t]);

  const backupServices = useRef(new Map<string, BackupService>());
  const [restoreSource, setRestoreSource] = useState<RestoreSource | null>(null);
  const serviceFor = useCallback((ws: Workspace, store: Parameters<NonNullable<typeof backup>["createService"]>[1]) => {
    if (!backup) return null;
    let s = backupServices.current.get(ws.id);
    if (!s) { s = backup.createService(ws, store); backupServices.current.set(ws.id, s); }
    return s;
  }, [backup]);

  // Tic periódico: revisa si algún espacio tiene un respaldo vencido (RF-15). Cada espacio se respalda de forma independiente.
  useEffect(() => {
    if (!backup) return;
    return backup.onTick(() => {
      void (async () => {
        const list = await workspaces.list();
        if (!list.ok) return;
        for (const ws of list.value) {
          if (!(await ensureLock(ws.id))) continue; // otra ventana lo edita: ella se encarga de su respaldo
          const o = await workspaces.open(ws.id);
          if (o.ok) await serviceFor(o.value.workspace, o.value.store)?.tick();
        }
      })();
    });
  }, [backup, workspaces, serviceFor, ensureLock]);

  // Una nota guardada desde la ventana de captura aparece en el espacio abierto sin tener que recargar.
  useEffect(() => {
    if (!onCaptured || !opened) return;
    return onCaptured((id) => { if (opened.workspace.id === id) void opened.controller.refresh(); });
  }, [onCaptured, opened]);

  // Atajos globales: se leen de las preferencias en cada pulsación para respetar reasignaciones al instante.
  const actions = useRef<Record<string, () => void>>({});
  actions.current = {
    "page.new": () => { if (opened) { void opened.controller.createPage(null).then(() => setView("page")); } },
    "palette.open": () => { if (opened) setPaletteOpen(true); },
    "capture.open": () => setCaptureOpen(true),
    "cards.generate": () => { if (opened && view === "page") window.dispatchEvent(new Event(GENERATE_CARDS_EVENT)); },
    "theme.toggle": () => theme.setMode(theme.resolved === "dark" ? "light" : "dark"),
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const combo = comboFromEvent(e);
      if (!combo) return;
      const id = Object.entries(loadBindings(preferences)).find(([, c]) => c === combo)?.[0];
      const run = id ? actions.current[id] : undefined;
      if (run) { e.preventDefault(); run(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preferences]);

  const bindings = loadBindings(preferences);
  const shortcutOf = (id: string) => formatCombo(bindings[id] ?? null, detectPlatform());
  const ariaOf = (id: string) => toAriaShortcut(bindings[id] ?? null, detectPlatform());
  const paletteActions: PaletteAction[] = [
    { id: "page.new", label: t("shortcuts.pageNew"), run: () => actions.current["page.new"]?.(), shortcut: shortcutOf("page.new"), ariaShortcut: ariaOf("page.new") },
    { id: "theme.toggle", label: t("shortcuts.themeToggle"), run: () => actions.current["theme.toggle"]?.(), shortcut: shortcutOf("theme.toggle"), ariaShortcut: ariaOf("theme.toggle") },
    { id: "capture.open", label: t("shortcuts.captureOpen"), run: () => setCaptureOpen(true), shortcut: shortcutOf("capture.open"), ariaShortcut: ariaOf("capture.open") },
    { id: "settings.open", label: t("settings.title"), run: () => setSettingsOpen(true) },
    { id: "guide.open", label: t("guide.open"), run: () => void openGuide() },
    { id: "guide.openModal", label: t("guide.openModal"), run: () => setWelcomeModalOpen(true) },
    ...(unified ? [{ id: "sync.status.syncNow", label: t("sync.status.syncNow"), run: () => void unified.syncNow() }] : []),
  ].map((a) => (a.shortcut ? a : { id: a.id, label: a.label, run: a.run }));

  /** Inicializa la primera instalación: crea «Mis apuntes» (captura) + Espacio de Bienvenida y abre «Introducción rápida» con el modal. */
  const bootstrapFirstRun = async () => {
    const personalName = tRef.current("guide.personalWorkspaceName");
    const personal = await workspaces.create({ name: personalName });
    if (!personal.ok) { setError(coreText(personal.error.message)); return; }
    await workspaces.setCaptureDefault(personal.value.id).catch(() => {});
    setNoWorkspaces(false);

    const guideName = tRef.current("guide.workspaceName");
    const guide = await seedGuideWorkspace({
      workspaces,
      clock,
      lang: i18n.language.startsWith("en") ? "en" : "es",
      name: guideName,
      ...(backup ? { assetsFor: backup.assetsFor, loadShots: loadGuideShots } : {}),
    });
    if (guide.ok) {
      setWorkspacesVersion((v) => v + 1);
      const ctrl = await openWorkspace(guide.value.id);
      if (ctrl) await ctrl.select(guide.value.quickIntroPageId);
    } else {
      await openWorkspace(personal.value.id);
    }
    if (preferences.get("welcome_modal_seen") !== "1") {
      setWelcomeModalOpen(true);
    }
  };

  const startLocalOnboarding = async () => {
    if (onboardingBusy) return;
    setOnboardingBusy(true);
    setError(null);
    try {
      preferences.set("onboarding_storage_choice", "local");
      await bootstrapFirstRun();
    } finally {
      setOnboardingBusy(false);
    }
  };

  const openCloudBackupSetup = () => {
    if (unified && unifiedBackup) setView("backup");
    else if (backup) {
      setRestoreSource(backup.createRestoreSource());
      setView("restore");
    }
  };

  /** Abre la guía de bienvenida; si no existe (p. ej. instalación anterior o la borraron), la crea una sola vez. */
  const openGuide = async () => {
    const name = tRef.current("guide.workspaceName");
    const list = await workspaces.list();
    const found = list.ok ? list.value.find((w) => w.name === name) : undefined;
    if (found) { await openWorkspace(found.id); return; }
    const r = await seedGuideWorkspace({ workspaces, clock, lang: i18n.language.startsWith("en") ? "en" : "es", name, ...(backup ? { assetsFor: backup.assetsFor, loadShots: loadGuideShots } : {}) });
    if (!r.ok) { setError(coreText(r.error.message)); return; }
    setWorkspacesVersion((v) => v + 1);
    await openWorkspace(r.value.id);
  };

  // `t` cambia al cambiar de idioma; si openWorkspace dependiera de él, el arranque se repetiría y sacaría de la pantalla actual.
  const openWorkspace = useCallback(async (id: string): Promise<WorkspaceController | null> => {
    setError(null);
    if (!(await ensureLock(id))) { setLockedId(id); setOpened(null); setView("locked"); return null; }
    setLockedId(null);
    const r = await workspaces.open(id);
    if (!r.ok) {
      const d = r.error.details as { reason?: string; location?: string } | undefined;
      setError(d?.reason === "UNAVAILABLE" ? tRef.current("workspace.unavailable", { location: d.location ?? "" }) : tRef.current("workspace.openFailed"));
      setView("workspaces");
      return null;
    }
    const controller = new WorkspaceController(r.value.store, clock);
    await controller.refresh();
    setOpened({ workspace: r.value.workspace, controller });
    setView("page");
    preferences.set(LAST_WORKSPACE_KEY, r.value.workspace.id);
    // Archivos sin uso (RF-2.8): en segundo plano, solo al abrir; un fallo nunca estorba (no borra nada si algo falla, DP-9).
    // En escritorio y en la web el almacén llega por `backup.assetsFor`; sin él no hay almacén que limpiar.
    if (backup) {
      const assets = backup.assetsFor(r.value.workspace.location);
      // Primero se limpia y después se leen los PDF que falten para la búsqueda (p. ej. tras restaurar).
      void gcAssets({ store: r.value.store, assets }).then(() => indexPendingPdfs(r.value.store, assets, clock)).catch(() => {});
    }
    return controller;
  }, [workspaces, clock, ensureLock, backup, preferences]);

  // Tras eliminar un espacio: si era el abierto, se pasa al predeterminado (o al primero); sin espacios, vuelve la bienvenida.
  const afterWorkspaceDeleted = useCallback(async (deletedId: string) => {
    const list = await workspaces.list();
    const rest = list.ok ? list.value : [];
    if (rest.length === 0) { setOpened(null); setNoWorkspaces(true); setView("workspaces"); return; }
    if (openedRef.current?.workspace.id !== deletedId) return;
    setOpened(null);
    await openWorkspace((rest.find((w) => w.isCaptureDefault) ?? rest[0]!).id);
    setView("workspaces");
  }, [workspaces, openWorkspace]);

  // La ventana de recordatorio, avisos de conflicto o recordatorios piden abrir una página concreta en su espacio.
  const openPageInWorkspace = useCallback(async (workspaceId: string, pageId: string) => {
    const cur = openedRef.current;
    const c = cur?.workspace.id === workspaceId ? cur.controller : await openWorkspace(workspaceId);
    if (!c) return;
    await c.refresh();
    await c.select(pageId);
    setView("page");
  }, [openWorkspace]);

  const flushDeferredPages = useCallback(async () => {
    if (!backup || flushingDeferredRef.current || deferredPagesRef.current.length === 0) return;
    flushingDeferredRef.current = true;
    try {
      const remaining: DeferredRemotePage[] = [];
      let shouldRefreshOpen = false;
      for (const d of deferredPagesRef.current) {
        if (isPageActivelyEdited(d.workspaceId, d.pageId)) {
          remaining.push(d);
          continue;
        }
        const applied = await applyDeferredPage({ workspaces, assetsFor: backup.assetsFor }, d);
        if (!applied.ok) {
          remaining.push(d);
        } else if (openedRef.current?.workspace.id === d.workspaceId) {
          shouldRefreshOpen = true;
        }
      }
      deferredPagesRef.current = remaining;
      if (shouldRefreshOpen) await openedRef.current?.controller.refresh();
    } finally {
      flushingDeferredRef.current = false;
    }
  }, [backup, workspaces, isPageActivelyEdited]);

  useEffect(() => {
    void flushDeferredPages();
  }, [view, opened, flushDeferredPages]);

  useEffect(() => {
    if (!opened) return;
    return opened.controller.subscribe(() => { void flushDeferredPages(); });
  }, [opened, flushDeferredPages]);

  useEffect(() => {
    const onSaveStatus = () => { void flushDeferredPages(); };
    const offSave = saveStatusStore.subscribe(onSaveStatus);
    const onFocusOut = () => { setTimeout(() => { void flushDeferredPages(); }, 0); };
    const mainEl = document.getElementById("contenido");
    mainEl?.addEventListener("focusout", onFocusOut);
    return () => {
      offSave();
      mainEl?.removeEventListener("focusout", onFocusOut);
    };
  }, [flushDeferredPages]);

  handleRemoteAppliedRef.current = async (result: ApplyRemoteSyncResult) => {
    if (result.deferredPages.length > 0) {
      const byKey = new Map(deferredPagesRef.current.map((d) => [`${d.workspaceId}:${d.pageId}`, d]));
      for (const d of result.deferredPages) byKey.set(`${d.workspaceId}:${d.pageId}`, d);
      deferredPagesRef.current = [...byKey.values()];
    }

    if (result.appliedWorkspaces.length > 0 || result.deletedWorkspaces.length > 0) {
      setWorkspacesVersion((v) => v + 1);
    }

    if (result.activeWorkspaceDeleted) {
      const list = await workspaces.list();
      const rest = list.ok ? list.value : [];
      setOpened(null);
      if (rest.length === 0) {
        setNoWorkspaces(true);
        setView("workspaces");
        setSyncNotice(tRef.current("syncNotice.activeWorkspaceDeletedEmpty"));
      } else {
        setNoWorkspaces(false);
        await openWorkspace((rest.find((w) => w.isCaptureDefault) ?? rest[0]!).id);
        setSyncNotice(tRef.current("syncNotice.activeWorkspaceDeleted"));
      }
      return;
    }

    if (!openedRef.current && (result.appliedWorkspaces.length > 0 || result.appliedPages > 0)) {
      const list = await workspaces.list();
      if (list.ok && list.value.length > 0) {
        setNoWorkspaces(false);
        await openWorkspace((list.value.find((w) => w.isCaptureDefault) ?? list.value[0]!).id);
        return;
      }
    }

    const cur = openedRef.current;
    if (cur) {
      if (result.appliedWorkspaces.includes(cur.workspace.id)) {
        const list = await workspaces.list();
        const updatedWs = list.ok ? list.value.find((w) => w.id === cur.workspace.id) : undefined;
        if (updatedWs) {
          setOpened((prev) => (prev && prev.workspace.id === updatedWs.id ? { ...prev, workspace: updatedWs } : prev));
        }
      }
      if (result.appliedPages > 0 || result.deletedPages > 0) {
        await cur.controller.refresh();
      }
    }
  };

  const handleRemotePull = useCallback(async (pulled: RemotePullSummary) => {
    if (pulled.workspacesChanged) {
      setWorkspacesVersion((v) => v + 1);
      const list = await workspaces.list();
      if (list.ok) {
        const cur = openedRef.current;
        if (!cur && list.value.length > 0) {
          setNoWorkspaces(false);
          await openWorkspace(startWorkspace(list.value, preferences.get(LAST_WORKSPACE_KEY)).id);
          return;
        }
        if (cur) {
          const updatedWs = list.value.find((w) => w.id === cur.workspace.id);
          if (!updatedWs) {
            await afterWorkspaceDeleted(cur.workspace.id);
            return;
          }
          if (updatedWs.name !== cur.workspace.name || updatedWs.color !== cur.workspace.color || updatedWs.isCaptureDefault !== cur.workspace.isCaptureDefault) {
            setOpened({ workspace: updatedWs, controller: cur.controller });
          }
        }
      }
    }
    const cur = openedRef.current;
    if (cur && pulled.touchedWorkspaceIds.includes(cur.workspace.id)) {
      await cur.controller.notifyRemoteChanges(pulled.updatedPagesByWorkspace[cur.workspace.id] ?? []);
    }
  }, [workspaces, openWorkspace, afterWorkspaceDeleted, preferences]);

  useEffect(() => {
    if (!unified) return;
    return unified.onRemoteApplied((pulled) => void handleRemotePull(pulled));
  }, [unified, handleRemotePull]);

  useEffect(() => {
    if (!onOpenTask) return;
    return onOpenTask(({ workspaceId, pageId }) => void openPageInWorkspace(workspaceId, pageId));
  }, [onOpenTask, openPageInWorkspace]);

  useEffect(() => {
    void (async () => {
      const list = await workspaces.list();
      if (!list.ok || list.value.length === 0) {
        if (!openedRef.current) { setNoWorkspaces(list.ok); setView("workspaces"); }
        return;
      }
      if (!openedRef.current) {
        // Primero el espacio que se estaba usando al cerrar; si ya no existe, el predeterminado.
        await openWorkspace(startWorkspace(list.value, preferences.get(LAST_WORKSPACE_KEY)).id);
      }
      // Antes de cualquier otra acción: resumen único de vencidos y tareas de hoy de todos los espacios (RF-12)
      if (center) { const s = await center.summary(); if (s.overdue.length + s.today.length > 0) setView("reminders"); }
    })();
  }, [workspaces, openWorkspace, center, preferences]);

  useStorageSync(preferences);
  useEffect(() => { applyAppearance(document.documentElement, loadAppearance(preferences)); }, [preferences]);
  useEffect(() => installInputModality(), []); // puntero frente a teclado: decide si se ve el anillo de foco (spec 004, RF-5)
  const density = useDensity();
  const searchCombo = formatCombo(loadBindings(preferences)["palette.open"] ?? null, detectPlatform());

  const pendingConflicts = useMemo(() => {
    const raw = syncStatus.pendingConflicts ?? persistedConflicts;
    return raw.filter((c) => !dismissedConflictIds.has(c.id));
  }, [syncStatus.pendingConflicts, persistedConflicts, dismissedConflictIds]);

  const dismissConflict = useCallback(async (conflictId: string) => {
    setDismissedConflictIds((prev) => new Set([...prev, conflictId]));
    setPersistedConflicts((prev) => prev.filter((c) => c.id !== conflictId));
    const store = unifiedBackup?.syncState;
    if (!store) return;
    const st = await store.load();
    if (!st) return;
    await store.save({ ...st, pendingConflicts: st.pendingConflicts.filter((c) => c.id !== conflictId) });
  }, [unifiedBackup]);

  const dismissAllConflicts = useCallback(async () => {
    setDismissedConflictIds(new Set(pendingConflicts.map((c) => c.id)));
    setPersistedConflicts([]);
    const store = unifiedBackup?.syncState;
    if (!store) return;
    const st = await store.load();
    if (!st) return;
    await store.save({ ...st, pendingConflicts: [] });
  }, [unifiedBackup, pendingConflicts]);

  const [hasLocalData, setHasLocalData] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await workspaces.list();
      if (!alive || !list.ok) return;
      if (list.value.length > 1) { setHasLocalData(true); return; }
      if (list.value.length === 0) { setHasLocalData(false); return; }
      const snap = opened?.controller.getSnapshot();
      if (snap) {
        setHasLocalData(snap.tree.length > 0 || snap.trash.length > 0);
        return;
      }
      const o = await workspaces.open(list.value[0]!.id);
      if (!alive || !o.ok) return;
      const rows = await o.value.store.query<{ n: number }>("SELECT count(*) AS n FROM pages");
      if (alive) setHasLocalData((rows[0]?.n ?? 0) > 0);
    })();
    return () => { alive = false; };
  }, [workspaces, workspacesVersion, opened]);

  const [latestRollback, setLatestRollback] = useState<RollbackMeta | null>(null);
  const refreshLatestRollback = useCallback(async () => {
    if (!unifiedBackup?.rollback) { setLatestRollback(null); return; }
    const latest = await unifiedBackup.rollback.latest().catch(() => null);
    setLatestRollback(latest);
  }, [unifiedBackup]);
  useEffect(() => { void refreshLatestRollback(); }, [refreshLatestRollback]);

  const applySnapshot = useCallback(async (files: Map<string, Uint8Array>) => {
    if (!backup) return;
    const split = splitUnifiedBackup(files);
    if (!split.ok) return split;
    const targetIds = new Set(split.value.workspaces.map((w) => w.meta.id));
    const toDeleteLocally: string[] = [];
    const wsList = await workspaces.list();
    if (!wsList.ok) return wsList;
    for (const w of wsList.value) {
      if (!targetIds.has(w.id)) {
        toDeleteLocally.push(`workspaces/${w.id}/workspace.json`);
      } else {
        const openedWs = await workspaces.open(w.id);
        if (openedWs.ok) {
          const rows = await openedWs.value.store.query<{ id: string }>("SELECT id FROM pages");
          for (const row of rows) {
            const pagePath = `workspaces/${w.id}/data/${row.id}.json`;
            if (!files.has(pagePath)) toDeleteLocally.push(pagePath);
          }
        }
      }
    }
    const res = await applyRemoteSync(
      {
        workspaces,
        assetsFor: backup.assetsFor,
        activeWorkspaceId: openedRef.current?.workspace.id ?? null,
        onPreferencesApplied: (prefs) => applyRemotePreferencesRef.current(prefs),
                    ...personalDictionaryHooks,
      },
      {
        toApplyLocally: files,
        toDeleteLocally,
        toUpload: new Map(),
        toRemoveRemotely: [],
        mergedTombstones: [],
        conflicts: [],
        warnings: [],
      },
    );
    if (!res.ok) return res;
    await handleRemoteAppliedRef.current(res.value);
    return res;
  }, [backup, workspaces]);

  const handleInspectDestination = useCallback(async () => {
    const dest = await configuredDestination();
    if (!dest.ok) return dest;
    return inspectDestination(dest.value);
  }, [configuredDestination]);

  const handleResolveOnboarding = useCallback(async (strategy: InitialSyncStrategy) => {
    if (!unified || !unifiedBackup?.syncState || !unifiedBackup.rollback || !backup || !appBackupService) return;
    const dest = await configuredDestination();
    if (!dest.ok) throw new Error(coreText(dest.error.message));
    const existingState = await unifiedBackup.syncState.load();
    const res = await resolveInitialSync(
      {
        dest: dest.value,
        service: appBackupService,
        workspaces,
        assetsFor: backup.assetsFor,
        rollbackStore: unifiedBackup.rollback,
        syncStateStore: unifiedBackup.syncState,
        clock,
        device: {
          deviceId: existingState?.deviceId ?? "dev-local",
          deviceName: existingState?.deviceName ?? "Equipo",
        },
        activeWorkspaceId: openedRef.current?.workspace.id ?? null,
        editorGuard,
        onPreferencesApplied: (prefs) => applyRemotePreferencesRef.current(prefs),
                    ...personalDictionaryHooks,
      },
      strategy,
    );
    if (!res.ok) throw new Error(coreText(res.error.message));
    if (res.value.strategy === "start_fresh") {
      unified.setContinuous(false);
      saveUnifiedConfig(preferences, { ...loadUnifiedConfig(preferences), continuous: false });
    } else {
      if ("applied" in res.value) {
        await handleRemoteAppliedRef.current(res.value.applied);
      }
      await refreshLatestRollback();
    }
  }, [unified, unifiedBackup, backup, appBackupService, configuredDestination, workspaces, clock, editorGuard, preferences, refreshLatestRollback]);

  const handleListRevisions = useCallback(async () => {
    const dest = await configuredDestination();
    if (!dest.ok) return dest;
    return listRemoteRevisions(dest.value);
  }, [configuredDestination]);

  const handleRestoreRevision = useCallback(async (opts: { revisionId: string; propagateToRemote: boolean }) => {
    if (!unified || !unifiedBackup?.rollback || !appBackupService) return;
    const dest = await configuredDestination();
    if (!dest.ok) throw new Error(coreText(dest.error.message));
    const res = await restoreFromRevision({
      dest: dest.value,
      revisionId: opts.revisionId,
      rollbackStore: unifiedBackup.rollback,
      buildCurrentSnapshot: () => appBackupService.buildSnapshot(),
      applySnapshot,
      clock,
      propagateToRemote: opts.propagateToRemote,
      onPropagate: async () => {
        if (unifiedBackup.syncState && backup) {
          const existingState = await unifiedBackup.syncState.load();
          const pushRes = await resolveInitialSync(
            {
              dest: dest.value,
              service: appBackupService,
              workspaces,
              assetsFor: backup.assetsFor,
              rollbackStore: unifiedBackup.rollback!,
              syncStateStore: unifiedBackup.syncState,
              clock,
              device: {
                deviceId: existingState?.deviceId ?? "dev-local",
                deviceName: existingState?.deviceName ?? "Equipo",
              },
            },
            "push_overwrite",
          );
          if (!pushRes.ok) throw new Error(coreText(pushRes.error.message));
        } else {
          await unified.syncNow();
        }
      },
      onPauseSync: () => {
        unified.setContinuous(false);
        saveUnifiedConfig(preferences, { ...loadUnifiedConfig(preferences), continuous: false });
      },
    });
    if (!res.ok) throw new Error(coreText(res.error.message));
    await refreshLatestRollback();
  }, [unified, unifiedBackup, appBackupService, configuredDestination, applySnapshot, clock, backup, workspaces, preferences, refreshLatestRollback]);

  const handleExportSnapshot = useCallback(async () => {
    if (!appBackupService) return;
    const res = await exportManualSnapshot({ buildCurrentSnapshot: () => appBackupService.buildSnapshot(), clock });
    if (!res.ok) throw new Error(coreText(res.error.message));
    if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return;
    const blob = new Blob([res.value.bytes as Uint8Array<ArrayBuffer>], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement("a");
      a.href = url;
      const d = new Date(res.value.createdAt);
      const pad = (n: number) => String(n).padStart(2, "0");
      a.download = `v-note-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
  }, [appBackupService, clock]);

  const handleImportSnapshot = useCallback(async (bytes: Uint8Array) => {
    if (!unifiedBackup?.rollback || !appBackupService) return;
    const res = await importManualSnapshot({
      bytes,
      rollbackStore: unifiedBackup.rollback,
      buildCurrentSnapshot: () => appBackupService.buildSnapshot(),
      applySnapshot,
      clock,
    });
    if (!res.ok) throw new Error(coreText(res.error.message));
    await refreshLatestRollback();
  }, [unifiedBackup, appBackupService, applySnapshot, clock, refreshLatestRollback]);

  const handleRevertRollback = useCallback(async () => {
    if (!unifiedBackup?.rollback) return;
    const res = await restoreLatestRollback({
      store: unifiedBackup.rollback,
      applySnapshot,
    });
    if (!res.ok) throw new Error(coreText(res.error.message));
    await refreshLatestRollback();
  }, [unifiedBackup, applySnapshot, refreshLatestRollback]);

  // Sin «Sincronizar ahora» aparte: el botón Guardar de la cabecera guarda y sincroniza (en vistas sin Guardar, la insignia lo ofrece).
  const syncBadge = useMemo(() => unified ? (
    <div className="flex shrink-0 items-center">
      <SyncStatusBadge
        status={syncStatus}
        {...(view === "page" ? {} : { onSyncNow: () => void unified.syncNow() })}
        onReconnect={() => setView("backup")}
        onOpenSettings={() => setView("backup")}
        onOpenConflicts={() => {
          conflictNoticeRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        }}
      />
    </div>
  ) : null, [unified, syncStatus, view]);

  const sidebar = useMemo(
    () =>
      opened ? (
        <div className="flex h-full flex-col">
          <div className="border-b border-[var(--c-border)] p-2">
            <WorkspaceSwitcher manager={workspaces} active={{ id: opened.workspace.id, name: opened.workspace.name }} onOpen={(id) => void openWorkspace(id)} onManage={() => setView("workspaces")} refreshKey={workspacesVersion} />
          </div>
          <div className="min-h-64 flex-1 overflow-hidden">
            <WorkspaceAssetsContext.Provider value={backup?.assetsFor(opened.workspace.location)}>
            <Sidebar controller={opened.controller} onPageOpened={() => setView("page")} onSearch={() => setPaletteOpen(true)} searchCombo={searchCombo} rowHeight={rowHeightFor(density)} />
            </WorkspaceAssetsContext.Provider>
          </div>
          <SidebarLinks
            groups={[[
              { id: "capture", label: t("capture.open"), icon: "inbox", onClick: () => setCaptureOpen(true) },
              { id: "graph", label: t("graph.title"), icon: "graph", onClick: () => setView("graph") },
              { id: "review", label: t("study.review.title"), icon: "flashcard", onClick: () => setView("review") },
              { id: "tags", label: t("tags.title"), icon: "tag", onClick: () => setView("tags") },
              ...(center ? [{ id: "reminders", label: t("reminders.title"), icon: "reminder" as const, onClick: () => setView("reminders") }] : []),
              ...(backup ? [{ id: "import", label: t("import.title"), icon: "import" as const, onClick: () => setView("import") }] : []),
              { id: "trash", label: t("app.trash"), icon: "delete", onClick: () => setView("trash") },
              ...(backup ? [{ id: "backup", label: t("app.backup"), icon: "backup" as const, onClick: () => setView("backup") }] : []),
              ...(backup && !unified ? [{ id: "restore", label: t("app.restore"), icon: "restore" as const, onClick: () => { setRestoreSource(backup.createRestoreSource()); setView("restore"); } }] : []),
              { id: "settings", label: t("app.settings"), icon: "settings", onClick: () => setSettingsOpen(true) },
            ]]}
          />
        </div>
      ) : view === "loading" ? (
        <div />
      ) : (
        <div className="flex flex-col gap-2 p-2">
          <Button onClick={() => setView("workspaces")}>{t("workspace.title")}</Button>
        </div>
      ),
    [opened, t, view, workspaces, openWorkspace, backup, unified, center, density, searchCombo, workspacesVersion],
  );

  const header = opened && view === "page" ? (
    <AppHeader controller={opened.controller} now={() => clock.now()} onNavigate={(id) => { void opened.controller.select(id); setView("page"); }}
      status={syncBadge} {...(unified ? { onSave: () => void unified.syncNow() } : {})} />
  ) : syncBadge ? (
    <>
      <div className="flex-1" />
      {syncBadge}
    </>
  ) : undefined;

  return (
    <GlobalShortcutProvider value={shortcutState}>
    <AppShell sidebar={sidebar} preferences={preferences} header={header}>
      {updates && <UpdateNotice check={updates.check} onDownload={updates.openDownload} />}
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      {syncNotice && (
        <div className="m-2">
          <InlineAlert tone="info" onDismiss={() => setSyncNotice(null)} dismissLabel={t("syncNotice.dismiss")}>
            {syncNotice}
          </InlineAlert>
        </div>
      )}
      {unified && pendingConflicts.length > 0 && (
        <div ref={conflictNoticeRef} className="m-2">
          <ConflictNotice
            conflicts={pendingConflicts}
            onOpenPage={(wsId, pageId) => void openPageInWorkspace(wsId, pageId)}
            onDismiss={(id) => void dismissConflict(id)}
            onDismissAll={() => void dismissAllConflicts()}
          />
        </div>
      )}
      {view === "loading" && <p role="status" className="p-4 opacity-70">{t("app.loading")}</p>}
      {view === "workspaces" && noWorkspaces && !opened && (
        <WelcomeScreen
          busy={onboardingBusy}
          error={error}
          onStartLocal={() => void startLocalOnboarding()}
          onConnectGoogleDrive={openCloudBackupSetup}
          onConnectGitHub={openCloudBackupSetup}
          onOtherOptions={openCloudBackupSetup}
        />
      )}
      {view === "workspaces" && !(noWorkspaces && !opened) && (
        <WorkspaceManagerView
          key={workspacesVersion}
          manager={workspaces}
          activeId={opened?.workspace.id ?? null}
          onOpen={(id) => void openWorkspace(id)}
          onCreated={(w) => void openWorkspace(w.id)}
          onDeleted={(id) => void afterWorkspaceDeleted(id)}
          onUpdated={() => setWorkspacesVersion((v) => v + 1)}
          showSyncBanner={Boolean(unified && !loadUnifiedConfig(preferences).continuous && preferences.get("onboarding_storage_choice") !== "local" && preferences.get("onboarding_storage_choice") !== "dismissed")}
          onConnectDrive={() => setView("backup")}
          onConnectGitHub={() => setView("backup")}
          onDismissSyncPrompt={() => { preferences.set("onboarding_storage_choice", "dismissed"); setWorkspacesVersion((v) => v + 1); }}
          {...(revealLocation ? { onRevealLocation: revealLocation } : {})}
          {...(pickFolder ? { pickFolder } : {})}
        />
      )}
      {view === "workspaces" && !opened && !noWorkspaces && backup && (
        <div className="px-4">
          <Button onClick={() => { setRestoreSource(backup.createRestoreSource()); setView("restore"); }}>{t("app.restore")}</Button>
        </div>
      )}
      {view === "locked" && lockedId && (
        <div className="m-4"><InlineAlert tone="warning" action={{ label: t("workspace.retry"), onClick: () => void openWorkspace(lockedId) }}>{t("workspace.lockedElsewhere")}</InlineAlert></div>
      )}
      {view === "reminders" && center && (
        <RemindersView center={center} activeWorkspaceId={opened?.workspace.id ?? null} onOpen={(wsId, pageId) => void openPageInWorkspace(wsId, pageId)} />
      )}
      {view === "review" && opened && (
        <ReviewView controller={opened.controller} now={clock.now.bind(clock)} onOpenPage={(id) => void opened.controller.select(id).then(() => setView("page"))} />
      )}
      {view === "import" && opened && backup && (
        <ImportView store={opened.controller.store} assets={backup.assetsFor(opened.workspace.location)} clock={clock}
          onOpen={(id) => void (async () => { await opened.controller.refresh(); await opened.controller.select(id); setView("page"); })()} />
      )}
      {view === "graph" && opened && (
        <GraphView controller={opened.controller} currentPageId={opened.controller.getSnapshot().selectedId}
          onOpen={(id) => void (async () => { await opened.controller.select(id); setView("page"); })()} />
      )}
      <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} preferences={preferences} />
      {view === "trash" && opened && <TrashView controller={opened.controller} />}
      {view === "tags" && opened && <TagsView controller={opened.controller} onOpenPage={(id) => { void opened.controller.select(id); setView("page"); }} />}
      {view === "backup" && backup && (
        unified && unifiedBackup ? (
          <UnifiedBackupPanel
            controller={unified}
            preferences={preferences}
            keychain={unifiedBackup.keychain}
            fetch={unifiedBackup.fetch}
            pickFolder={unifiedBackup.pickFolder}
            oauth={unifiedBackup.oauth}
            openAuthUrl={unifiedBackup.openAuthUrl}
            platform={backup.platform}
            onRestoreAll={() => setView("restoreAll")}
            syncState={unifiedBackup.syncState}
            hasLocalData={hasLocalData}
            onInspectDestination={handleInspectDestination}
            onListRevisions={handleListRevisions}
            onExportSnapshot={handleExportSnapshot}
            {...(unifiedBackup.syncState && unifiedBackup.rollback ? { onResolveOnboarding: handleResolveOnboarding } : {})}
            {...(unifiedBackup.rollback ? {
              onRestoreRevision: handleRestoreRevision,
              onImportSnapshot: handleImportSnapshot,
              latestRollback,
              onRevertRollback: handleRevertRollback,
            } : {})}
          />
        ) : opened ? (
          <BackupPanelFor ws={opened.workspace} workspaces={workspaces} serviceFor={serviceFor} platform={backup.platform} />
        ) : null
      )}
      {view === "restoreAll" && unified && (
        <RestoreAllPanel restore={restoreAll} onDone={() => {
          void workspaces.list().then((l) => {
            if (!openedRef.current && l.ok && l.value.length > 0) {
              void openWorkspace(startWorkspace(l.value, preferences.get(LAST_WORKSPACE_KEY)).id);
            } else {
              setView("workspaces");
            }
          });
        }} onCancel={() => setView("backup")} />
      )}
      {view === "restore" && backup && restoreSource && (
        <RestoreWizard
          source={restoreSource}
          workspaces={workspaces}
          assetsFor={backup.assetsFor}
          onDone={(w) => void openWorkspace(w.id)}
          onCancel={() => setView(opened ? "page" : "workspaces")}
        />
      )}
      {opened && (
        <CommandPalette
          controller={opened.controller}
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onOpenPage={(id) => { void opened.controller.select(id); setView("page"); }}
          actions={paletteActions}
          onCreatePage={(title) => { void opened.controller.createPage(null, title).then(() => setView("page")); }}
        />
      )}
      <WelcomeModal
        open={welcomeModalOpen}
        onClose={() => { preferences.set("welcome_modal_seen", "1"); setWelcomeModalOpen(false); }}
        onFinish={() => { preferences.set("welcome_modal_seen", "1"); }}
      />
      {captureOpen && (
        <Dialog open onOpenChange={(o) => { if (!o) setCaptureOpen(false); }} title={t("capture.title")}>
          <QuickCaptureView manager={workspaces} clock={clock} embedded onClose={() => setCaptureOpen(false)}
            onSaved={(id) => { setCaptureOpen(false); if (opened?.workspace.id === id) void opened.controller.refresh(); }} />
        </Dialog>
      )}
      {view === "page" && opened && <PageZoom preferences={preferences}><PageArea controller={opened.controller} workspace={opened.workspace} renderPageBody={renderPageBody} {...(exporter ? { exporter } : {})} /></PageZoom>}
    </AppShell>
    </GlobalShortcutProvider>
  );
}

function BackupPanelFor({ ws, workspaces, serviceFor, platform }: {
  ws: Workspace; workspaces: ReturnType<typeof useServices>["workspaces"];
  serviceFor: (ws: Workspace, store: Parameters<NonNullable<ReturnType<typeof useServices>["backup"]>["createService"]>[1]) => BackupService | null;
  platform: "desktop" | "web";
}) {
  const [service, setService] = useState<BackupService | null>(null);
  useEffect(() => {
    void workspaces.open(ws.id).then((o) => { if (o.ok) setService(serviceFor(o.value.workspace, o.value.store)); });
  }, [ws.id, workspaces, serviceFor]);
  return service ? <BackupPanel service={service} platform={platform} /> : null;
}

function findPage(nodes: readonly PageNode[], id: string): PageNode["page"] | null {
  for (const n of nodes) {
    if (n.page.id === id) return n.page;
    const f = findPage(n.children, id);
    if (f) return f;
  }
  return null;
}

function findKind(nodes: readonly { page: { id: string; kind: string }; children: readonly never[] }[] | readonly PageNode[], id: string): string | null {
  for (const n of nodes as readonly PageNode[]) {
    if (n.page.id === id) return n.page.kind;
    const k = findKind(n.children, id);
    if (k) return k;
  }
  return null;
}

function PageArea({ controller, workspace, renderPageBody, exporter }: { controller: WorkspaceController; workspace: Workspace; renderPageBody: AppProps["renderPageBody"]; exporter?: NonNullable<ReturnType<typeof useServices>["exporter"]> }) {
  const { t } = useTranslation();
  const snap = useWorkspace(controller);
  const { backup, exporter: exporterSvc } = useServices();
  // Los archivos de la portada viven en el almacén del espacio (escritorio y web los aportan por el respaldo o la exportación).
  // Una sola instancia por espacio: si cambiara en cada render, la imagen de la portada se volvería a cargar (parpadeo).
  const assetsRuntime = backup ?? exporterSvc;
  const assets = useMemo(() => assetsRuntime?.assetsFor(workspace.location), [assetsRuntime, workspace.location]);
  const [exporting, setExporting] = useState<string | null>(null);
  // Sin página abierta (espacio nuevo, o tras eliminar la que se veía) se dice qué hacer en vez de dejar el área en blanco.
  if (!snap.selectedId) return (
    <div className="flex min-h-96 items-center justify-center p-8">
      <EmptyState illustration="pages" title={t("page.noneOpen")} hint={t("page.noneOpenHint")} action={{ label: t("page.createFirst"), onClick: () => void controller.createPage(null) }} />
    </div>
  );
  const kind = findKind(snap.tree, snap.selectedId);
  const pageStyle = findPage(snap.tree, snap.selectedId)?.style ?? {};
  const dialog = exporting && exporter ? (
    <ExportDialog key={exporting} controller={controller} pageId={exporting} assets={exporter.assetsFor(workspace.location)} runtime={exporter.runtime} onClose={() => setExporting(null)} />
  ) : null;
  const onExport = exporter ? (id: string) => setExporting(id) : undefined;
  if (kind === "database" || kind === "board") {
    return (
      <PageStyleScope as="article" style={pageStyle} className="mx-auto max-w-6xl p-6">
        <PageHeader controller={controller} pageId={snap.selectedId} assets={assets} workspaceName={workspace.name} {...(onExport ? { onExport } : {})} />
        <DatabasePage key={snap.selectedId} controller={controller} pageId={snap.selectedId} assets={assets} />
        {dialog}
      </PageStyleScope>
    );
  }
  return (
    <PageBody style={pageStyle}>
      <PageHeader controller={controller} pageId={snap.selectedId} assets={assets} workspaceName={workspace.name} {...(onExport ? { onExport } : {})} />
      {renderPageBody?.(snap.selectedId, controller, workspace)}
      {dialog}
    </PageBody>
  );
}
