import { useCallback, useEffect, useMemo, useState, type MutableRefObject } from "react";
import {
  AppBackupService,
  UnifiedBackupController,
  applyRemoteSync,
  createDestination,
  type ActiveEditorGuard,
  type ApplyRemoteSyncResult,
  type ConflictRecord,
  type PortablePreferenceKey,
  type UnifiedBackupStatus,
} from "@vnote/modules/backup";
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
};

/** Respaldo unificado: un controlador por aplicación, su ciclo de vida (foco, red, escrituras) y los conflictos pendientes. */
export function useUnifiedBackup({
  workspaces, clock, backup, unifiedBackup, preferences, spell, personalDictionaryHooks, editorGuard,
  openedRef, applyRemotePreferencesRef, handleRemoteAppliedRef, onPortablePrefSetRef, suppressPrefNotifyRef,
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

  return { configuredDestination, appBackupService, unified, syncStatus, pendingConflicts, dismissConflict, dismissAllConflicts };
}
