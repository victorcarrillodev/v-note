import { useCallback, useEffect, useState } from "react";
import { coreText } from "@vnote/shared/i18n";
import {
  applyRemoteSync,
  exportManualSnapshot,
  importManualSnapshot,
  inspectDestination,
  listRemoteRevisions,
  resolveInitialSync,
  restoreFromRevision,
  restoreLatestRollback,
  splitUnifiedBackup,
  type ActiveEditorGuard,
  type AppBackupService,
  type ApplyRemoteSyncResult,
  type InitialSyncStrategy,
  type PortablePreferenceKey,
  type RollbackMeta,
  type UnifiedBackupController,
  type createDestination,
} from "@vnote/modules/backup";
import { loadUnifiedConfig, saveUnifiedConfig } from "@vnote/modules/backup/ui";
import type { PreferenceStore } from "@vnote/modules/settings/ui";
import type { AppServices } from "./services";

export type SnapshotActionsDeps = {
  backup: AppServices["backup"];
  unifiedBackup: AppServices["unifiedBackup"];
  unified: UnifiedBackupController | null;
  appBackupService: AppBackupService | null;
  configuredDestination: () => ReturnType<typeof createDestination>;
  workspaces: AppServices["workspaces"];
  clock: AppServices["clock"];
  editorGuard: ActiveEditorGuard;
  preferences: PreferenceStore;
  openedRef: { readonly current: { workspace: { id: string } } | null };
  applyRemotePreferencesRef: { readonly current: (prefs: Partial<Record<PortablePreferenceKey, unknown>>) => void };
  handleRemoteAppliedRef: { readonly current: (result: ApplyRemoteSyncResult) => Promise<void> };
  personalDictionaryHooks: { onPersonalDictionaryApplied?: (words: string[], base?: string[]) => void | Promise<void> };
};

/** Acciones del panel de respaldo sobre instantáneas: revisiones remotas, exportar e importar, y deshacer la última restauración. */
export function useSnapshotActions({
  backup, unifiedBackup, unified, appBackupService, configuredDestination, workspaces, clock, editorGuard,
  preferences, openedRef, applyRemotePreferencesRef, handleRemoteAppliedRef, personalDictionaryHooks,
}: SnapshotActionsDeps) {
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
      saveUnifiedConfig(preferences, { ...loadUnifiedConfig(preferences), continuous: true });
      unified.setContinuous(true);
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
      // Diferido: revocar síncronamente corta la descarga en WebView2 (Windows).
      setTimeout(() => URL.revokeObjectURL?.(url), 1000);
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

  return {
    latestRollback, handleInspectDestination, handleResolveOnboarding, handleListRevisions,
    handleRestoreRevision, handleExportSnapshot, handleImportSnapshot, handleRevertRollback,
  };
}
