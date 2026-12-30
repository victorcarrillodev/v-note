import { useCallback, useEffect, useMemo, useState, type MutableRefObject } from "react";
import { newId } from "@vnote/shared";
import {
  AppBackupService,
  DEFAULT_WINDOW_CLOSE_TIMEOUT_MS,
  UnifiedBackupController,
  applyRemoteSync,
  createDestination,
  runLegacyConflictCleanupOnce,
  type ActiveEditorGuard,
  type ApplyRemoteSyncResult,
  type ConflictRecord,
  type PortablePreferenceKey,
  type UnifiedBackupStatus,
} from "@vnote/modules/backup";
import { PagesRepo } from "@vnote/modules/content";
import { loadUnifiedConfig } from "@vnote/modules/backup/ui";
import type { PreferenceStore } from "@vnote/modules/settings/ui";
import type { useSpellcheckServices } from "@vnote/modules/spellcheck/ui";
import type { AppServices } from "./services";
import { createBaseManifestStore } from "./baseManifestStore";
import { readPortablePreferences } from "./portablePreferences";

export type UnifiedBackupDeps = {
  workspaces: AppServices["workspaces"];
  clock: AppServices["clock"];
  backup: AppServices["backup"];
  unifiedBackup: AppServices["unifiedBackup"];
  preferences: PreferenceStore;
  spell: ReturnType<typeof useSpellcheckServices>;
  personalDictionaryHooks: { onPersonalDictionaryApplied?: (words: string[], base?: string[]) => void | Promise<void> };
  editorGuard: ActiveEditorGuard;
  openedRef: { readonly current: { workspace: { id: string } } | null };
  applyRemotePreferencesRef: { readonly current: (prefs: Partial<Record<PortablePreferenceKey, unknown>>) => void };
  handleRemoteAppliedRef: { readonly current: (result: ApplyRemoteSyncResult) => Promise<void> };
  onPortablePrefSetRef: MutableRefObject<((key: string) => void) | null>;
  suppressPrefNotifyRef: { readonly current: boolean };
  windowClose?: AppServices["windowClose"];
};

/** Respaldo unificado: un controlador por aplicación, su ciclo de vida (foco, red, escrituras) y los conflictos pendientes. */
export function useUnifiedBackup({
  workspaces, clock, backup, unifiedBackup, preferences, spell, personalDictionaryHooks, editorGuard,
  openedRef, applyRemotePreferencesRef, handleRemoteAppliedRef, onPortablePrefSetRef, suppressPrefNotifyRef, windowClose,
}: UnifiedBackupDeps) {
  // Respaldo unificado: un controlador por aplicación; cada escritura en cualquier espacio avisa para el modo continuo.
  /** Destino según la configuración vigente (se lee de las preferencias en cada uso, para respetar cambios al instante). */
  const configuredDestination = useCallback(() => {
    if (!unifiedBackup) return Promise.resolve({ ok: false as const, error: { kind: "INVALID" as const, message: "", retryable: false } });
    const cfg = loadUnifiedConfig(preferences);
    return createDestination(cfg.destination, {
      fetch: unifiedBackup.fetch, keychain: unifiedBackup.keychain,
      folderPort: () => { const path = loadUnifiedConfig(preferences).folderPath; return path && unifiedBackup.folderPort ? unifiedBackup.folderPort(path) : null; },
    }, { encrypted: cfg.encrypted === true });
  }, [unifiedBackup, preferences]);
  const appBackupService = useMemo(() => {
    if (!unifiedBackup || !backup) return null;
    const manifestStore = createBaseManifestStore(preferences);
    return new AppBackupService({
      workspaces,
      assetsFor: backup.assetsFor,
      clock,
      manifestStore,
      portablePreferences: () => readPortablePreferences(preferences),
      ...(spell ? { personalDictionary: () => spell.personal.backupEntries() } : {}),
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
              defaultDeviceName: unifiedBackup.deviceName ?? "Equipo",
              deviceIdFactory: () => newId(),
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

  // RF-104: al cerrar la ventana se sincroniza lo pendiente con un límite de tiempo; si no alcanza, sube en el siguiente inicio.
  useEffect(() => {
    if (!unified || !windowClose) return;
    return windowClose.onBeforeClose(() => unified.flushOnClose().then(() => undefined), { timeoutMs: DEFAULT_WINDOW_CLOSE_TIMEOUT_MS });
  }, [unified, windowClose]);

  const [syncStatus, setSyncStatus] = useState<UnifiedBackupStatus>({ state: "idle", lastSyncAt: null });

  useEffect(() => {
    if (!unified) {
      setSyncStatus({ state: "idle", lastSyncAt: null });
      return;
    }
    setSyncStatus(unified.status());
    const offStatus = unified.onStatus(setSyncStatus);
    let alive = true;
    const isConflictAlive = async (rec: ConflictRecord): Promise<boolean> => {
      if (rec.originalPageId === rec.conflictPageId) {
        const list = await workspaces.list();
        return list.ok && list.value.some((w) => w.id === rec.workspaceId);
      }
      const opened = await workspaces.open(rec.workspaceId);
      if (!opened.ok) return false;
      const page = await new PagesRepo(opened.value.store, clock).get(rec.conflictPageId);
      return page.ok && page.value.deletedAt === null && /\(conflicto - .+\)$/.test(page.value.title);
    };

    const initConflicts = async () => {
      if (unifiedBackup?.syncState) {
        const cleanup = await runLegacyConflictCleanupOnce({
          workspaces,
          clock,
          syncState: unifiedBackup.syncState,
          deviceName: () => unifiedBackup.deviceName ?? "Equipo",
          ...(unifiedBackup.rollback ? { rollbackStore: unifiedBackup.rollback } : {}),
          ...(appBackupService ? { buildLocalSnapshot: () => appBackupService.buildLocalState() } : {}),
        }).catch(() => null);
        if (!alive) return;
        if (cleanup && cleanup.ok && cleanup.value.trashed > 0) {
          const cur = openedRef.current as { workspace: { id: string }; controller?: { refresh(): Promise<void> } } | null;
          if (cur?.controller && cleanup.value.touchedWorkspaceIds.includes(cur.workspace.id)) {
            await cur.controller.refresh();
          }
        }
      }
      if (!alive) return;
      await unified.hydratePendingConflicts(isConflictAlive).catch(() => {});
    };
    void initConflicts();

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
  }, [unified, unifiedBackup, workspaces, preferences, clock, appBackupService, openedRef]);

  // Única fuente de verdad: el controlador (RF-106).
  const pendingConflicts = syncStatus.pendingConflicts ?? [];

  const dismissConflict = useCallback(async (conflictId: string) => {
    if (!unified) return;
    await unified.removeConflict(conflictId);
  }, [unified]);

  const dismissAllConflicts = useCallback(async () => {
    if (!unified) return;
    await unified.clearConflicts();
  }, [unified]);

  return { configuredDestination, appBackupService, unified, syncStatus, pendingConflicts, dismissConflict, dismissAllConflicts };
}
