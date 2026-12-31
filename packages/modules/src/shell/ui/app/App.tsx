import { newId } from "@vnote/shared";
import { coreText } from "@vnote/shared/i18n";
import { UpdateNotice } from "./UpdateNotice";
import { Button, Dialog, InlineAlert, SAVED_ACCENTS_EVENT, hasOpenModal, loadSavedAccents } from "@vnote/shared/design";
import { commitImport } from "@vnote/modules/import";
import { ImportView } from "@vnote/modules/import/ui";
import { GlobalShortcutProvider, useGlobalShortcut } from "@vnote/modules/capture/ui";
import { indexPendingPdfs } from "@vnote/modules/content/ui";
import { QuickCaptureView } from "@vnote/modules/capture/ui";
import { GraphView } from "@vnote/modules/graph/ui";
import { parseStickyLines, SqliteStickyRepo, StickyService } from "@vnote/modules/stickies";
import { QuickStickyDialog, StickiesView, type LinkablePage } from "@vnote/modules/stickies/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { type AssetStore, type Block, type InstanceLockHandle, type PageNode } from "@vnote/modules/content";
import { type Workspace } from "@vnote/modules/workspaces";
import {
  loadConflictComparison,
  resolveConflict,
  restoreAllFromBackup,
  type ActiveEditorGuard,
  type ApplyRemoteSyncResult,
  type BackupService,
  type ConflictResolutionChoice,
  type ConflictReviewItem,
  type PortablePreferenceKey,
  type RemotePullSummary,
  type RestoreSource,
} from "@vnote/modules/backup";
import { AppServicesProvider, useServices, type AppServices } from "./services";
import { UnsplashProvider } from "@vnote/modules/unsplash/ui";
import { AssistantProvider } from "@vnote/modules/assistant/ui";
import { ReviewView } from "@vnote/modules/flashcards/ui";
import { useCharts } from "@vnote/modules/charts/ui";
import { PageZoom } from "@vnote/modules/editor/ui";
import { AppErrorBoundary } from "@vnote/shared/feedback";
import { ToastProvider } from "@vnote/shared/feedback";
import { AppShell } from "@vnote/modules/settings/ui";
import { AppHeader } from "../layout/AppHeader";
import { applyAppearance, loadAppearance, saveStatusStore, useStorageSync } from "@vnote/modules/settings/ui";
import { WelcomeScreen } from "@vnote/modules/settings/ui";
import { loadGuideShots, seedGuideWorkspace, seedPersonalStarterPages, SpotlightTour, type GuideFeatureId } from "@vnote/modules/guide/ui";
import { WorkspaceSwitcher } from "../sidebar/WorkspaceSwitcher";
import { SidebarLinks } from "../sidebar/SidebarLinks";
import { useDensity, rowHeightFor } from "@vnote/shared/design";
import { installInputModality } from "@vnote/shared/design";
import { detectPlatform } from "@vnote/shared/design";
import { formatCombo, toAriaShortcut } from "@vnote/modules/settings/ui";
import { ThemeProvider, useTheme, type PreferenceStore } from "@vnote/modules/settings/ui";
import { CommandPalette, templateActions, type PaletteAction } from "@vnote/modules/palette/ui";
import { ReminderCenter } from "@vnote/modules/reminders/ui";
import { RemindersView } from "@vnote/modules/reminders/ui";
import { SettingsPanel } from "../settings/SettingsView";
import { loadBindings } from "@vnote/modules/settings/ui";
import { gcAssets, openDailyNote } from "@vnote/modules/content";
import { comboFromEvent } from "@vnote/modules/settings";
import { Sidebar } from "../sidebar/Sidebar";
import { WorkspaceAssetsContext } from "@vnote/modules/workspaces/ui";
import { TrashView } from "@vnote/modules/content/ui";
import { TagsView } from "@vnote/modules/tags/ui";
import { SpellcheckProvider, WorkspaceReviewHost, useSpellcheckServices, type OpenDictionaries } from "@vnote/modules/spellcheck/ui";
import { createSpellSession } from "@vnote/modules/spellcheck";
import { WorkspaceManagerView } from "@vnote/modules/workspaces/ui";
import { WorkspaceController } from "@vnote/modules/editor/ui";
import { ConflictNotice, ConflictReviewDialog, RestoreAllPanel, RestoreWizard, SyncStatusBadge, UnifiedBackupPanel, loadUnifiedConfig } from "@vnote/modules/backup/ui";
import { GENERATE_CARDS_EVENT } from "@vnote/modules/editor/ui";
import { RunnerProvider } from "@vnote/modules/runner/ui";
import { createBrowserRunner } from "@vnote/modules/runner/ui";
import { hideSplash } from "./splash";
import { PageArea } from "./PageArea";
import { TRACKED_PORTABLE_PREF_KEYS, applyPortablePreferences } from "./portablePreferences";
import { useSnapshotActions } from "./useSnapshotActions";
import { useRemoteApply } from "./useRemoteApply";
import { useUnifiedBackup } from "./useUnifiedBackup";

export type View = "loading" | "page" | "trash" | "workspaces" | "backup" | "restore" | "restoreAll" | "locked" | "reminders" | "graph" | "import" | "tags" | "review" | "stickies";
export type Opened = { workspace: Workspace; controller: WorkspaceController };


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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncSavedAccents = () => {
      trackedPreferences.set("savedAccents", JSON.stringify(loadSavedAccents()));
    };
    window.addEventListener(SAVED_ACCENTS_EVENT, syncSavedAccents);
    return () => window.removeEventListener(SAVED_ACCENTS_EVENT, syncSavedAccents);
  }, [trackedPreferences]);

  const body = (
    <ToastProvider><AppErrorBoundary><Main renderPageBody={renderPageBody} preferences={trackedPreferences} onPortablePrefSetRef={onPortablePrefSetRef} /></AppErrorBoundary></ToastProvider>
  );
  return (
    <ThemeProvider preferences={trackedPreferences}>
      <AppServicesProvider services={services}>
        <UnsplashProvider runtime={services.unsplash} preferences={trackedPreferences}>
          <AssistantProvider runtime={services.assistant} preferences={trackedPreferences}>
            {runner ? <RunnerProvider value={runner}>{body}</RunnerProvider> : body}
          </AssistantProvider>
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
  const { workspaces, clock, backup, unifiedBackup, updates, systemInfo, exporter, pickFolder, onOpenTask, revealLocation, instanceLock, reminders, globalShortcut, onCaptured, windowClose } = useServices();
  const spell = useSpellcheckServices();
  const personalDictionaryHooks = useMemo(() => (spell ? { onPersonalDictionaryApplied: (words: string[], base?: string[]) => spell.personal.replaceAll(words, base) } : {}), [spell]);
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
  const [focusMode, setFocusMode] = useState(false);
  const fileSaver = useCharts().saver;
  const [quickStickyOpen, setQuickStickyOpen] = useState(false);
  const [quickStickyLinkedPage, setQuickStickyLinkedPage] = useState<string | null>(null);
  const [activeStickyBoardId, setActiveStickyBoardId] = useState<string | null>(null);
  const [activeStickyNoteId, setActiveStickyNoteId] = useState<string | null>(null);
  const [stickiesVersion, setStickiesVersion] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backupInitialDest, setBackupInitialDest] = useState<"local-folder" | "google-drive" | "dropbox" | "github" | undefined>(undefined);
  const [conflictReviewOpen, setConflictReviewOpen] = useState(false);
  const [conflictReviewInitialId, setConflictReviewInitialId] = useState<string | undefined>(undefined);
  const openConflictReview = useCallback((initialId?: string) => {
    setConflictReviewInitialId(initialId);
    setConflictReviewOpen(true);
  }, []);
  const shortcutState = useGlobalShortcut(globalShortcut?.service, preferences, globalShortcut?.command ?? "");
  const viewRef = useRef(view);
  viewRef.current = view;
  // Dentro de la app el corrector conoce además el diccionario del espacio abierto.
  const openDictionary = opened?.controller.dictionary;
  const openSpell = useMemo(() => spell && { ...spell, workspace: openDictionary }, [spell, openDictionary]);
  // Revisión de todo el espacio: cada página se revisa con sus propios datos (`pagesText`).
  const workspaceSpell = useMemo(() => (openSpell ? createSpellSession(openSpell, () => ({ pageId: "workspace" })) : null), [openSpell]);
  const openDictionaries = (): OpenDictionaries => {
    if (!opened) return {};
    const { controller, workspace } = opened;
    const id = controller.getSnapshot().selectedId, page = id ? controller.pageInTree(id) : null;
    return {
      workspace: { name: workspace.name, dictionary: controller.dictionary },
      ...(page ? { page: { name: page.title.trim() || t("app.untitled"), dictionary: controller.pageDictionary(page.id) } } : {}),
    };
  };
  const workspaceText = useCallback(() => opened?.controller.pagesText() ?? Promise.resolve([]), [opened]);
  const openedRef = useRef(opened);
  openedRef.current = opened;
  const suppressPrefNotifyRef = useRef(false);
  const conflictNoticeRef = useRef<HTMLDivElement>(null);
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
    try { applyPortablePreferences(prefs, { theme, preferences, i18n }); } finally { suppressPrefNotifyRef.current = false; }
  }, [theme, preferences, i18n]);
  const applyRemotePreferencesRef = useRef(applyRemotePreferences);
  applyRemotePreferencesRef.current = applyRemotePreferences;

  const handleRemoteAppliedRef = useRef<(result: ApplyRemoteSyncResult) => Promise<void>>(async () => {});

  const { configuredDestination, appBackupService, unified, syncStatus, pendingConflicts, dismissConflict, dismissAllConflicts } = useUnifiedBackup({
    workspaces, clock, backup, unifiedBackup, preferences, spell, personalDictionaryHooks, editorGuard,
    openedRef, applyRemotePreferencesRef, handleRemoteAppliedRef, onPortablePrefSetRef, suppressPrefNotifyRef,
    ...(windowClose ? { windowClose } : {}),
  });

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

  // Espacios con el respaldo antiguo por espacio a GitHub activo: no se cifra, se avisa al activar el cifrado (RF-16).
  const legacyBackupWorkspaces = useCallback(async () => {
    const list = await workspaces.list();
    if (!list.ok) return [];
    const names: string[] = [];
    for (const ws of list.value) {
      const o = await workspaces.open(ws.id);
      const st = o.ok ? await serviceFor(o.value.workspace, o.value.store)?.getSettings() : null;
      if (st?.enabled && st.owner && st.repo) names.push(ws.name);
    }
    return names;
  }, [workspaces, serviceFor]);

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
    "daily.open": () => {
      if (!opened) return;
      const c = opened.controller;
      void openDailyNote(clock, { findByTitle: async (title) => (await c.findPages(title, 50)).find((p) => p.title === title) ?? null, create: (title) => c.createPage(null, title) })
        .then(async (r) => { if (!r.ok) { setError(coreText(r.error.message)); return; } if (!r.value.created) await c.select(r.value.id); setView("page"); });
    },
    "focus.toggle": () => setFocusMode((f) => !f),
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (hasOpenModal() || document.querySelector("[data-fullscreen-dialog]")) return;
      const combo = comboFromEvent(e);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.getModifierState?.("AltGraph") && e.shiftKey && e.key.toLowerCase() === "n" && openedRef.current) {
        e.preventDefault();
        setQuickStickyOpen(true);
        return;
      }
      if (!combo) return;
      const id = Object.entries(loadBindings(preferences)).find(([, c]) => c === combo)?.[0];
      const run = id ? actions.current[id] : undefined;
      if (run) { e.preventDefault(); run(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preferences]);

  const bindings = loadBindings(preferences);
  const shortcutOf = (id: string) => formatCombo(bindings[id] ?? null, detectPlatform(), t);
  const ariaOf = (id: string) => toAriaShortcut(bindings[id] ?? null, detectPlatform());
  const stickyService = useMemo(() => (opened ? new StickyService(new SqliteStickyRepo(opened.controller.store), clock) : null), [opened, clock]);
  const paletteActions: PaletteAction[] = [
    { id: "page.new", label: t("shortcuts.pageNew"), run: () => actions.current["page.new"]?.(), shortcut: shortcutOf("page.new"), ariaShortcut: ariaOf("page.new") },
    { id: "stickies.quick", label: t("stickies.quick.shortcut"), run: () => setQuickStickyOpen(true), shortcut: "Ctrl+Shift+N" },
    { id: "daily.open", label: t("shortcuts.dailyOpen"), run: () => actions.current["daily.open"]?.(), shortcut: shortcutOf("daily.open"), ariaShortcut: ariaOf("daily.open") },
    { id: "focus.toggle", label: t("shortcuts.focusToggle"), run: () => actions.current["focus.toggle"]?.(), shortcut: shortcutOf("focus.toggle"), ariaShortcut: ariaOf("focus.toggle") },
    { id: "theme.toggle", label: t("shortcuts.themeToggle"), run: () => actions.current["theme.toggle"]?.(), shortcut: shortcutOf("theme.toggle"), ariaShortcut: ariaOf("theme.toggle") },
    { id: "capture.open", label: t("shortcuts.captureOpen"), run: () => setCaptureOpen(true), shortcut: shortcutOf("capture.open"), ariaShortcut: ariaOf("capture.open") },
    { id: "settings.open", label: t("settings.title"), run: () => setSettingsOpen(true) },
    { id: "guide.open", label: t("guide.open"), run: () => void openGuide() },
    { id: "guide.openModal", label: t("guide.openModal"), run: () => setWelcomeModalOpen(true) },
    ...(unified ? [{ id: "sync.status.syncNow", label: t("sync.status.syncNow"), run: () => void unified.syncNow() }] : []),
    ...(opened ? templateActions((k) => t(k), (title, blocks) => { void opened.controller.createPage(null, title, undefined, blocks).then(() => setView("page")); }) : []),
  ].map((a) => (a.shortcut ? a : { id: a.id, label: a.label, run: a.run }));

  /** Inicializa la primera instalación: crea «Mis apuntes» (captura) + Espacio de Bienvenida y abre «Introducción rápida» con el modal. */
  const bootstrapFirstRun = async () => {
    const personalName = tRef.current("guide.personalWorkspaceName");
    const personal = await workspaces.create({ name: personalName });
    if (!personal.ok) { setError(coreText(personal.error.message)); return; }
    await workspaces.setCaptureDefault(personal.value.id).catch(() => {});
    const lang = i18n.language.startsWith("en") ? "en" : "es";
    await seedPersonalStarterPages({
      workspaces,
      clock,
      workspaceId: personal.value.id,
      location: personal.value.location,
      lang,
      ...(backup ? { assetsFor: backup.assetsFor } : {}),
    });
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

  const openCloudBackupSetup = (destination?: "local-folder" | "google-drive" | "dropbox" | "github") => {
    setBackupInitialDest(destination);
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
    await Promise.all([controller.refresh(), controller.dictionary.load()]);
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

  useRemoteApply({
    backup, workspaces, isPageActivelyEdited, openedRef, view, opened, handleRemoteAppliedRef,
    setWorkspacesVersion, setOpened, setNoWorkspaces, setView, setSyncNotice, tRef, openWorkspace,
    onDeferredNeedsResync: () => { if (unified) void unified.syncNow(); },
  });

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
  const searchCombo = formatCombo(loadBindings(preferences)["palette.open"] ?? null, detectPlatform(), t);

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

  const {
    latestRollback, handleInspectDestination, handleResolveOnboarding, handleListRevisions,
    handleRestoreRevision, handleExportSnapshot, handleImportSnapshot, handleRevertRollback,
  } = useSnapshotActions({
    backup, unifiedBackup, unified, appBackupService, configuredDestination, workspaces, clock, editorGuard,
    preferences, openedRef, applyRemotePreferencesRef, handleRemoteAppliedRef, personalDictionaryHooks,
  });

  // Sin «Sincronizar ahora» aparte: el botón Guardar de la cabecera guarda y sincroniza (en vistas sin Guardar, la insignia lo ofrece).
  const syncBadge = useMemo(() => unified ? (
    <div className="flex shrink-0 items-center">
      <SyncStatusBadge
        status={syncStatus}
        {...(view === "page" ? {} : { onSyncNow: () => void unified.syncNow() })}
        onReconnect={() => setView("backup")}
        onOpenSettings={() => setView("backup")}
        onOpenConflicts={() => openConflictReview()}
      />
    </div>
  ) : null, [unified, syncStatus, view, openConflictReview]);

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
              { id: "stickies", label: t("stickies.title"), icon: "stickyNote", onClick: () => setView("stickies") },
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
      status={syncBadge} onRepeatTour={() => setWelcomeModalOpen(true)} onOpenGuide={() => void openGuide()} {...(unified ? { onSave: () => void unified.syncNow() } : {})} />
  ) : syncBadge ? (
    <>
      <div className="flex-1" />
      {syncBadge}
    </>
  ) : undefined;

  const openSticky = useCallback((boardId: string, noteId?: string) => {
    setActiveStickyBoardId(boardId);
    setActiveStickyNoteId(noteId ?? null);
    setView("stickies");
  }, []);

  const availablePages = useMemo<LinkablePage[]>(() => {
    if (!opened) return [];
    const out: LinkablePage[] = [];
    const walk = (nodes: readonly PageNode[], parentTitle?: string) => {
      for (const n of nodes) {
        if (n.page.deletedAt === null) {
          const title = n.page.title.trim();
          if (title) out.push({ id: n.page.id, title, ...(parentTitle ? { parentTitle } : {}) });
          walk(n.children, title || parentTitle);
        }
      }
    };
    walk(opened.controller.getSnapshot().tree);
    return out;
  }, [opened, view, workspacesVersion]);

  const stickyTagsIntegration = useMemo(
    () =>
      stickyService
        ? {
            listByTag: async (tagName: string) =>
              (await stickyService.listByTag(tagName)).map((n) => ({ id: n.id, boardId: n.boardId, title: n.title })),
            onOpenSticky: (boardId: string, noteId: string) => openSticky(boardId, noteId),
          }
        : undefined,
    [stickyService, openSticky],
  );

  const stickyRemindersIntegration = useMemo(
    () =>
      stickyService
        ? {
            list: async () =>
              (await stickyService.listWithReminders()).map((n) => ({
                id: n.id,
                boardId: n.boardId,
                title: n.title,
                reminderAt: n.reminderAt ?? "",
              })),
            onOpenSticky: (boardId: string, noteId: string) => openSticky(boardId, noteId),
            onClearReminder: async (id: string) => {
              await stickyService.updateNote(id, { reminderAt: null });
              setStickiesVersion((v) => v + 1);
            },
          }
        : undefined,
    [stickyService, openSticky],
  );

  const stickyGraphIntegration = useMemo(
    () =>
      stickyService
        ? {
            listLinked: async () =>
              (await stickyService.listLinkedNotes()).map(({ note, pageTitles }) => ({
                id: note.id,
                boardId: note.boardId,
                title: note.title,
                linkedPageTitles: pageTitles,
              })),
            onOpenSticky: (boardId: string, noteId: string) => openSticky(boardId, noteId),
          }
        : undefined,
    [stickyService, openSticky],
  );

  const convertStickyToPage = async (title: string, markdown: string, parentId: string | null = null): Promise<string> => {
    if (!opened) return "";
    const baseProps = { textColor: "default", textAlignment: "left", backgroundColor: "default" };
    const blocks: Block[] = parseStickyLines(markdown).map((line) => {
      if (line.kind === "check") {
        return {
          id: newId(),
          type: "checkListItem",
          props: { checked: line.checked, ...baseProps },
          content: [{ type: "text", text: line.text, styles: {} }],
          children: [],
        };
      }
      if (line.kind === "bullet") {
        return {
          id: newId(),
          type: "bulletListItem",
          props: baseProps,
          content: [{ type: "text", text: line.text, styles: {} }],
          children: [],
        };
      }
      return {
        id: newId(),
        type: "paragraph",
        props: baseProps,
        content: [{ type: "text", text: line.text, styles: {} }],
        children: [],
      };
    });
    const pageId = newId();
    const fallbackAssets: AssetStore = {
      put: () => Promise.reject(new Error("no assets")),
      get: () => Promise.resolve(null),
      has: () => Promise.resolve(false),
      delete: () => Promise.resolve(),
      list: () => Promise.resolve([]),
    };
    const assets = backup ? backup.assetsFor(opened.workspace.location) : fallbackAssets;
    const imported = await commitImport(
      {
        root: { id: pageId, title, blocks, children: [] },
        pageCount: 1,
        assets: new Map(),
        report: { source: "markdown", imported: [], approximated: [], omitted: [], brokenLinks: [] },
      },
      { store: opened.controller.store, assets, clock, parentId },
    );
    if (!imported.ok) return "";
    await opened.controller.refresh();
    await opened.controller.select(pageId);
    setView("page");
    return pageId;
  };

  if (view === "workspaces" && noWorkspaces && !opened) {
    return (
      <GlobalShortcutProvider value={shortcutState}>
        <main id="contenido" className="min-h-screen w-full overflow-y-auto bg-[var(--c-canvas)]">
          <WelcomeScreen
            busy={onboardingBusy}
            error={error}
            onStartLocal={() => void startLocalOnboarding()}
            onConnectGoogleDrive={() => openCloudBackupSetup("google-drive")}
            onConnectGitHub={() => openCloudBackupSetup("github")}
            onOtherOptions={() => openCloudBackupSetup()}
          />
        </main>
      </GlobalShortcutProvider>
    );
  }

  const goToPersonalWorkspace = async () => {
    const personalName = tRef.current("guide.personalWorkspaceName");
    const list = await workspaces.list();
    const found = list.ok ? list.value.find((w) => w.name === personalName) : undefined;
    if (found) await openWorkspace(found.id);
  };

  const tryGuideFeature = (feature: GuideFeatureId) => {
    if (!opened) return;
    if (feature === "board") void opened.controller.createDatabase(null, "board").then((r) => { if (r.ok) setView("page"); });
    else if (feature === "database") void opened.controller.createDatabase(null).then((r) => { if (r.ok) setView("page"); });
    else if (feature === "graph") setView("graph");
    else if (feature === "flashcards") setView("review");
  };

  return (
    <SpellcheckProvider value={openSpell}>
    <GlobalShortcutProvider value={shortcutState}>
    <AppShell sidebar={sidebar} preferences={preferences} header={header} focusMode={focusMode} onExitFocus={() => setFocusMode(false)}>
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
            onReview={(id) => openConflictReview(id)}
          />
        </div>
      )}
      {view === "loading" && <p role="status" className="p-4 opacity-70">{t("app.loading")}</p>}
      {view === "workspaces" && noWorkspaces && !opened && (
        <WelcomeScreen
          busy={onboardingBusy}
          error={error}
          onStartLocal={() => void startLocalOnboarding()}
          onConnectGoogleDrive={() => openCloudBackupSetup("google-drive")}
          onConnectGitHub={() => openCloudBackupSetup("github")}
          onOtherOptions={() => openCloudBackupSetup()}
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
          onConnectDrive={() => { setBackupInitialDest("google-drive"); setView("backup"); }}
          onConnectGitHub={() => { setBackupInitialDest("github"); setView("backup"); }}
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
        <RemindersView
          center={center}
          activeWorkspaceId={opened?.workspace.id ?? null}
          onOpen={(wsId, pageId) => void openPageInWorkspace(wsId, pageId)}
          {...(stickyRemindersIntegration ? { stickyReminders: stickyRemindersIntegration } : {})}
        />
      )}
      {view === "review" && opened && (
        <ReviewView controller={opened.controller} now={clock.now.bind(clock)} {...(fileSaver ? { saver: fileSaver } : {})} onOpenPage={(id) => void opened.controller.select(id).then(() => setView("page"))} />
      )}
      {view === "import" && opened && backup && (
        <ImportView store={opened.controller.store} assets={backup.assetsFor(opened.workspace.location)} clock={clock}
          onOpen={(id) => void (async () => { await opened.controller.refresh(); await opened.controller.select(id); setView("page"); })()} />
      )}
      {view === "graph" && opened && (
        <GraphView
          controller={opened.controller}
          currentPageId={opened.controller.getSnapshot().selectedId}
          onOpen={(id) => void (async () => { await opened.controller.select(id); setView("page"); })()}
          {...(stickyGraphIntegration ? { stickyNodes: stickyGraphIntegration } : {})}
        />
      )}
      {view === "stickies" && opened && stickyService && (
        <StickiesView
          service={stickyService}
          activeBoardId={activeStickyBoardId}
          initialNoteId={activeStickyNoteId}
          onInitialNoteHandled={() => setActiveStickyNoteId(null)}
          availablePages={availablePages}
          onSelectBoard={setActiveStickyBoardId}
          onBoardsChanged={() => setStickiesVersion((v) => v + 1)}
          onConvertToPage={(title, markdown, parentId) => convertStickyToPage(title, markdown, parentId ?? null)}
          onOpenPageLink={async (title) => {
            const found = await opened.controller.findPages(title);
            const exact = found.find((p) => p.title.trim().toLowerCase() === title.trim().toLowerCase()) ?? found[0];
            if (exact) {
              await opened.controller.select(exact.id);
              setView("page");
              return true;
            }
            return false;
          }}
          onCreateLinkedPage={async (title) => {
            const res = await opened.controller.createPage(null, title);
            if (!res.ok) return null;
            await opened.controller.select(res.value.id);
            setView("page");
            return res.value.id;
          }}
        />
      )}
      <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} preferences={preferences} systemInfo={systemInfo} dictionaries={openDictionaries()} />
      {view === "trash" && opened && <TrashView controller={opened.controller} />}
      {opened && workspaceSpell && <WorkspaceReviewHost source={workspaceText} subscribe={opened.controller.subscribe} session={workspaceSpell} onOpenPage={(id) => { void opened.controller.select(id); setView("page"); }} />}
      {view === "tags" && opened && (
        <TagsView
          controller={opened.controller}
          onOpenPage={(id) => { void opened.controller.select(id); setView("page"); }}
          {...(stickyTagsIntegration ? { stickyTags: stickyTagsIntegration } : {})}
        />
      )}
      {view === "backup" && backup && unified && unifiedBackup && (
        <UnifiedBackupPanel
          controller={unified}
          preferences={preferences}
          keychain={unifiedBackup.keychain}
          fetch={unifiedBackup.fetch}
          pickFolder={unifiedBackup.pickFolder}
          oauth={unifiedBackup.oauth}
          openAuthUrl={unifiedBackup.openAuthUrl}
          platform={backup.platform}
          initialDestination={backupInitialDest}
          onRestoreAll={() => setView("restoreAll")}
          legacyWorkspaces={legacyBackupWorkspaces}
          onOpenConflicts={() => openConflictReview()}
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
          {...(stickyService ? {
            searchStickies: async (q: string) => (await stickyService.search(q)).map((n) => ({ id: n.id, boardId: n.boardId, title: n.title, snippet: n.body.slice(0, 80) })),
            onOpenSticky: (boardId: string, noteId: string) => openSticky(boardId, noteId),
          } : {})}
        />
      )}
      <SpotlightTour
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
      {opened && stickyService && (
        <QuickStickyDialog
          open={quickStickyOpen}
          onOpenChange={(o) => {
            setQuickStickyOpen(o);
            if (!o) setQuickStickyLinkedPage(null);
          }}
          service={stickyService}
          defaultBoardId={activeStickyBoardId}
          initialLinkedPage={quickStickyLinkedPage}
          onCreated={(boardId, noteId) => {
            setStickiesVersion((v) => v + 1);
            if (!quickStickyLinkedPage) openSticky(boardId, noteId);
          }}
        />
      )}
      {unified && (
        <ConflictReviewDialog
          open={conflictReviewOpen}
          conflicts={pendingConflicts}
          initialConflictId={conflictReviewInitialId}
          loadComparison={async (item: ConflictReviewItem) => {
            const st = await unifiedBackup?.syncState?.load();
            const res = await loadConflictComparison(
              { workspaces, clock, deviceName: () => st?.deviceName ?? "Equipo" },
              item,
            );
            if (!res.ok) throw new Error(coreText(res.error.message));
            return res.value;
          }}
          onResolve={async (item: ConflictReviewItem, choice: ConflictResolutionChoice) => {
            const st = await unifiedBackup?.syncState?.load();
            const res = await resolveConflict(
              { workspaces, clock, deviceName: () => st?.deviceName ?? "Equipo" },
              item,
              choice,
            );
            if (!res.ok) throw new Error(coreText(res.error.message));
            await unified.removeConflict(item.id);
            const cur = openedRef.current;
            if (cur && cur.workspace.id === item.workspaceId) {
              await cur.controller.notifyRemoteChanges([item.originalPageId]);
            }
            if (loadUnifiedConfig(preferences).continuous) {
              void unified.syncNow();
            }
          }}
          onClose={() => setConflictReviewOpen(false)}
        />
      )}
      {view === "page" && opened && (
        <PageZoom preferences={preferences}>
          <PageArea
            controller={opened.controller}
            workspace={opened.workspace}
            renderPageBody={renderPageBody}
            onGoToPersonal={() => void goToPersonalWorkspace()}
            onTryFeature={tryGuideFeature}
            stickyService={stickyService}
            stickiesVersion={stickiesVersion}
            onOpenSticky={openSticky}
            onCreateStickyForPage={(pageTitle) => {
              setQuickStickyLinkedPage(pageTitle);
              setQuickStickyOpen(true);
            }}
            onOpenSearch={() => setPaletteOpen(true)}
            onOpenCapture={() => setCaptureOpen(true)}
            {...(stickyService ? { onCreateSticky: () => { setQuickStickyLinkedPage(null); setQuickStickyOpen(true); } } : {})}
            bindings={loadBindings(preferences)}
            platform={detectPlatform()}
            {...(exporter ? { exporter } : {})}
          />
        </PageZoom>
      )}
    </AppShell>
    </GlobalShortcutProvider>
    </SpellcheckProvider>
  );
}
