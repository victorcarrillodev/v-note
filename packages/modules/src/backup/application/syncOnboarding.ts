import { appError, err, ok, type Clock, type ErrorCode, type Result } from "@vnote/shared";
import type { AssetStore } from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import {
  diffManifest,
  validateRemoteManifest,
  type BackupDestination,
  type DestinationInfo,
  type DestResult,
  type RemoteManifest,
  type SyncReceipt,
} from "../domain/destination";
import { parsePortablePreferences, type PortablePreferenceKey } from "../domain/portablePrefs";
import { FORMAT_VERSION } from "../domain/serialize";
import {
  computeThreeWayMerge,
  type ConflictCopy,
  type MergePlan,
  type SyncDeviceInfo,
  type SyncWarning,
} from "../domain/syncMerge";
import type { BackupError } from "../ports/http";
import type { RollbackMeta, RollbackStore } from "../ports/rollbackPort";
import type { ConflictRecord, LocalSyncState, SyncStateStore } from "../ports/syncStatePort";
import type { AppBackupService } from "./appBackupService";
import {
  applyRemoteSync,
  type ActiveEditorGuard,
  type ApplyRemoteSyncResult,
} from "./applyRemoteSync";
import { createSafetyRollback, summarizeSnapshotFiles } from "./rollbackService";

export type DestinationInspection =
  | { kind: "empty"; info: DestinationInfo }
  | { kind: "unsupported_version"; info: DestinationInfo; manifest: RemoteManifest; message: string }
  | {
      kind: "has_data";
      info: DestinationInfo;
      manifest: RemoteManifest;
      summary: { workspaceCount: number; pageCount: number; updatedAt: number; deviceName?: string };
    };

export type InitialSyncStrategy = "pull_replace" | "merge" | "push_overwrite" | "start_fresh";

export type InitialSyncDeps = {
  dest: BackupDestination;
  service: Pick<AppBackupService, "buildLocalState" | "buildManifestV4"> &
    Partial<Pick<AppBackupService, "recordPortablePreferences">>;
  workspaces: WorkspaceManager;
  assetsFor: (location: string) => AssetStore;
  rollbackStore: RollbackStore;
  syncStateStore: SyncStateStore;
  clock: Clock;
  device: SyncDeviceInfo;
  destinationFingerprint?: string | null;
  activeWorkspaceId?: string | null;
  editorGuard?: ActiveEditorGuard;
  onPreferencesApplied?: (prefs: Partial<Record<PortablePreferenceKey, unknown>>) => void | Promise<void>;
  onPersonalDictionaryApplied?: (words: string[]) => void | Promise<void>;
  supportedFormatVersion?: number;
  maxAssetBytes?: number;
  signal?: AbortSignal;
};

export type InitialSyncResult =
  | { strategy: "start_fresh"; status: "paused" }
  | { strategy: "pull_replace"; status: "synced"; rollback: RollbackMeta; applied: ApplyRemoteSyncResult; baseManifest: RemoteManifest }
  | {
      strategy: "merge";
      status: "synced";
      applied: ApplyRemoteSyncResult;
      baseManifest: RemoteManifest;
      conflicts: ConflictCopy[];
      warnings: SyncWarning[];
    }
  | { strategy: "push_overwrite"; status: "synced"; baseManifest: RemoteManifest; receipt?: SyncReceipt };

const dec = new TextDecoder();
const WS_META_RE = /^workspaces\/([^/]+)\/workspace\.json$/;
const WS_DATA_RE = /^workspaces\/([^/]+)\/data\/([^/]+)\.json$/;

function fromBackupError(e: BackupError): Result<never> {
  const code: ErrorCode =
    e.kind === "UNSUPPORTED_VERSION"
      ? "UNSUPPORTED_VERSION"
      : e.kind === "INVALID"
        ? "INVALID"
        : e.kind === "REF_CONFLICT"
          ? "CONFLICT"
          : "STORAGE";
  return err(appError(code, e.message, { kind: e.kind }));
}

function inferSummaryFromFiles(manifest: RemoteManifest): { workspaceCount: number; pageCount: number } {
  if (manifest.summary) return manifest.summary;
  let workspaceCount = 0;
  let pageCount = 0;
  for (const path of Object.keys(manifest.files)) {
    if (WS_META_RE.test(path)) workspaceCount++;
    else if (WS_DATA_RE.test(path)) pageCount++;
  }
  return { workspaceCount, pageCount };
}

function collectRemoteWorkspaceIds(remoteFiles: Map<string, Uint8Array>): Set<string> {
  const ids = new Set<string>();
  const appWs = remoteFiles.get("app/workspaces.json");
  if (appWs) {
    try {
      const parsed = JSON.parse(dec.decode(appWs)) as { workspaces?: { id?: unknown }[] };
      if (Array.isArray(parsed.workspaces)) {
        for (const w of parsed.workspaces) {
          if (typeof w?.id === "string" && w.id.length > 0) ids.add(w.id);
        }
      }
    } catch {
      // Se infiere de las rutas si app/workspaces.json no es legible
    }
  }
  for (const path of remoteFiles.keys()) {
    const m = /^workspaces\/([^/]+)\//.exec(path);
    if (m) ids.add(m[1]!);
  }
  return ids;
}

function toConflictRecords(conflicts: readonly ConflictCopy[]): ConflictRecord[] {
  return conflicts.map((c) => ({
    id: `${c.workspaceId}:${c.conflictPageId}`,
    workspaceId: c.workspaceId,
    originalPageId: c.originalPageId,
    conflictPageId: c.conflictPageId,
    title: c.title,
    sourceDeviceName: c.sourceDeviceName,
    conflictAt: c.conflictAt,
  }));
}

async function persistSyncState(
  store: SyncStateStore,
  existing: LocalSyncState | null,
  deps: InitialSyncDeps,
  next: { baseManifest: RemoteManifest; tombstones: RemoteManifest["tombstones"]; pendingConflicts: ConflictRecord[] },
): Promise<void> {
  await store.save({
    deviceId: deps.device.deviceId,
    deviceName: deps.device.deviceName,
    destinationFingerprint: deps.destinationFingerprint ?? existing?.destinationFingerprint ?? null,
    baseManifest: next.baseManifest,
    tombstones: next.tombstones ?? [],
    pendingConflicts: next.pendingConflicts,
    lastSyncAt: deps.clock.now(),
  });
}

/**
 * Inspecciona un destino de respaldo en modo solo lectura (sin escribir nada)
 * para saber si está vacío, tiene datos compatibles o pertenece a una versión futura.
 */
export async function inspectDestination(
  dest: BackupDestination,
  opts: { supportedFormatVersion?: number; signal?: AbortSignal } = {},
): Promise<DestResult<DestinationInspection>> {
  if (opts.signal?.aborted) {
    return { ok: false, error: { kind: "UNKNOWN", message: "Cancelado", retryable: false } };
  }

  const infoRes = await dest.checkConnection(opts.signal);
  if (!infoRes.ok) return infoRes;
  if (opts.signal?.aborted) {
    return { ok: false, error: { kind: "UNKNOWN", message: "Cancelado", retryable: false } };
  }

  const manRes = await dest.readManifest(opts.signal);
  if (!manRes.ok) return manRes;

  const manifest = manRes.value;
  if (!manifest || Object.keys(manifest.files).length === 0) {
    return ok({ kind: "empty", info: infoRes.value });
  }

  const supported = opts.supportedFormatVersion ?? FORMAT_VERSION;
  const valid = validateRemoteManifest(manifest, supported);
  if (!valid.ok) {
    if (valid.error.kind === "UNSUPPORTED_VERSION") {
      return ok({
        kind: "unsupported_version",
        info: infoRes.value,
        manifest,
        message: valid.error.message,
      });
    }
    return valid;
  }

  const counts = inferSummaryFromFiles(manifest);
  return ok({
    kind: "has_data",
    info: infoRes.value,
    manifest,
    summary: {
      workspaceCount: counts.workspaceCount,
      pageCount: counts.pageCount,
      updatedAt: manifest.updatedAt,
      ...(manifest.deviceName !== undefined ? { deviceName: manifest.deviceName } : {}),
    },
  });
}

/**
 * Ejecuta la estrategia elegida en la incorporación inicial de un destino ya poblado
 * (`pull_replace`, `merge`, `push_overwrite` o `start_fresh`).
 */
export async function resolveInitialSync(
  deps: InitialSyncDeps,
  strategy: InitialSyncStrategy,
): Promise<Result<InitialSyncResult>> {
  if (strategy === "start_fresh") {
    return ok({ strategy: "start_fresh", status: "paused" });
  }

  if (deps.signal?.aborted) return err(appError("CANCELLED", "Cancelado"));
  const supported = deps.supportedFormatVersion ?? FORMAT_VERSION;
  const existingState = await deps.syncStateStore.load();

  const applyDeps = {
    workspaces: deps.workspaces,
    assetsFor: deps.assetsFor,
    ...(deps.activeWorkspaceId !== undefined ? { activeWorkspaceId: deps.activeWorkspaceId } : {}),
    ...(deps.editorGuard ? { editorGuard: deps.editorGuard } : {}),
    ...(deps.onPreferencesApplied ? { onPreferencesApplied: deps.onPreferencesApplied } : {}),
    ...(deps.onPersonalDictionaryApplied ? { onPersonalDictionaryApplied: deps.onPersonalDictionaryApplied } : {}),
  };

  if (strategy === "pull_replace") {
    const manRes = await deps.dest.readManifest(deps.signal);
    if (!manRes.ok) return fromBackupError(manRes.error);
    const remoteManifest = manRes.value;
    if (!remoteManifest) return err(appError("NOT_FOUND", "No hay ningún respaldo remoto para descargar"));
    const valid = validateRemoteManifest(remoteManifest, supported);
    if (!valid.ok) return fromBackupError(valid.error);

    const local = await deps.service.buildLocalState(
      deps.maxAssetBytes === undefined ? {} : { maxAssetBytes: deps.maxAssetBytes },
    );
    const rb = await createSafetyRollback({
      store: deps.rollbackStore,
      files: local.files,
      summary: local.summary,
      reason: "initial-pull-replace",
      clock: deps.clock,
    });
    if (!rb.ok) return rb;

    const dl = await deps.dest.downloadAll(deps.signal ? { signal: deps.signal } : undefined);
    if (!dl.ok) return fromBackupError(dl.error);

    const remoteWsIds = collectRemoteWorkspaceIds(dl.value);
    const toDeleteLocally: string[] = [];
    const localWsList = await deps.workspaces.list();
    if (!localWsList.ok) return localWsList;
    for (const w of localWsList.value) {
      if (!remoteWsIds.has(w.id)) toDeleteLocally.push(`workspaces/${w.id}/workspace.json`);
    }
    for (const path of local.files.keys()) {
      const m = WS_DATA_RE.exec(path);
      if (m && remoteWsIds.has(m[1]!) && !dl.value.has(path)) {
        toDeleteLocally.push(path);
      }
    }

    const plan: MergePlan = {
      toApplyLocally: dl.value,
      toDeleteLocally,
      toUpload: new Map(),
      toRemoveRemotely: [],
      mergedTombstones: remoteManifest.tombstones ?? [],
      conflicts: [],
      warnings: [],
    };
    const applied = await applyRemoteSync(applyDeps, plan);
    if (!applied.ok) return applied;

    const pulledPrefs = dl.value.get("app/preferences.json");
    if (pulledPrefs) {
      try {
        deps.service.recordPortablePreferences?.(
          parsePortablePreferences(JSON.parse(dec.decode(pulledPrefs))),
        );
      } catch {
        // ignorar preferencias malformadas
      }
    }

    await persistSyncState(deps.syncStateStore, existingState, deps, {
      baseManifest: remoteManifest,
      tombstones: remoteManifest.tombstones ?? [],
      pendingConflicts: [],
    });

    return ok({
      strategy: "pull_replace",
      status: "synced",
      rollback: rb.value,
      applied: applied.value,
      baseManifest: remoteManifest,
    });
  }

  if (strategy === "merge") {
    const manRes = await deps.dest.readManifest(deps.signal);
    if (!manRes.ok) return fromBackupError(manRes.error);
    const hasRemote = manRes.value !== null;
    const remoteManifest: RemoteManifest = manRes.value ?? {
      version: 4,
      updatedAt: 0,
      files: {},
      tombstones: [],
    };
    const valid = validateRemoteManifest(remoteManifest, supported);
    if (!valid.ok) return fromBackupError(valid.error);

    const local = await deps.service.buildLocalState(
      deps.maxAssetBytes === undefined ? {} : { maxAssetBytes: deps.maxAssetBytes },
    );
    let remoteFiles = new Map<string, Uint8Array>();
    if (hasRemote) {
      const dl = await deps.dest.downloadAll(deps.signal ? { signal: deps.signal } : undefined);
      if (!dl.ok) return fromBackupError(dl.error);
      remoteFiles = dl.value;
    }

    const nowMs = deps.clock.now();
    const mergeRes = await computeThreeWayMerge({
      base: null,
      localFiles: local.files,
      localTombstones: existingState?.tombstones ?? [],
      remoteManifest,
      remoteFiles,
      device: deps.device,
      nowMs,
      supportedFormatVersion: supported,
    });
    if (!mergeRes.ok) return fromBackupError(mergeRes.error);
    const plan = mergeRes.value;

    const applied = await applyRemoteSync(applyDeps, plan);
    if (!applied.ok) return applied;

    const mergedFiles = new Map<string, Uint8Array>(local.files);
    for (const p of plan.toDeleteLocally) mergedFiles.delete(p);
    for (const [p, b] of plan.toApplyLocally) mergedFiles.set(p, b);
    for (const [p, b] of plan.toUpload) mergedFiles.set(p, b);
    for (const p of plan.toRemoveRemotely) mergedFiles.delete(p);

    const mergedPrefs = mergedFiles.get("app/preferences.json");
    if (mergedPrefs) {
      try {
        deps.service.recordPortablePreferences?.(
          parsePortablePreferences(JSON.parse(dec.decode(mergedPrefs))),
        );
      } catch {
        // ignorar preferencias malformadas
      }
    }

    const diff = await diffManifest(mergedFiles, hasRemote ? remoteManifest : null, nowMs);
    const nextManifest = await deps.service.buildManifestV4(
      mergedFiles,
      hasRemote ? remoteManifest : null,
      {
        nowMs,
        summary: summarizeSnapshotFiles(mergedFiles),
        maxFormatVersion: local.maxFormatVersion,
        tombstones: plan.mergedTombstones,
      },
    );

    let finalManifest = remoteManifest;
    if (diff.put.length > 0 || diff.remove.length > 0 || !hasRemote || remoteManifest.version !== 4) {
      const up = await deps.dest.applyChanges(
        {
          put: diff.put,
          remove: diff.remove,
          nextManifest,
          expectedRevision: hasRemote ? (remoteManifest.revision ?? null) : null,
        },
        deps.signal ? { signal: deps.signal } : undefined,
      );
      if (!up.ok) return fromBackupError(up.error);
      finalManifest = up.value.manifest;
    }

    await persistSyncState(deps.syncStateStore, existingState, deps, {
      baseManifest: finalManifest,
      tombstones: plan.mergedTombstones,
      pendingConflicts: [...(existingState?.pendingConflicts ?? []), ...toConflictRecords(plan.conflicts)],
    });

    return ok({
      strategy: "merge",
      status: "synced",
      applied: applied.value,
      baseManifest: finalManifest,
      conflicts: plan.conflicts,
      warnings: plan.warnings,
    });
  }

  // push_overwrite
  const manRes = await deps.dest.readManifest(deps.signal);
  if (!manRes.ok) return fromBackupError(manRes.error);
  const remoteManifest = manRes.value;

  const local = await deps.service.buildLocalState(
    deps.maxAssetBytes === undefined ? {} : { maxAssetBytes: deps.maxAssetBytes },
  );
  const nowMs = deps.clock.now();
  const diff = await diffManifest(local.files, remoteManifest, nowMs);
  const nextManifest = await deps.service.buildManifestV4(local.files, remoteManifest, {
    nowMs,
    summary: local.summary,
    maxFormatVersion: local.maxFormatVersion,
    tombstones: existingState?.tombstones ?? [],
  });

  let finalManifest: RemoteManifest = nextManifest;
  let receipt: SyncReceipt | undefined;
  if (diff.put.length > 0 || diff.remove.length > 0 || remoteManifest === null || remoteManifest.version !== 4) {
    const up = await deps.dest.applyChanges(
      {
        put: diff.put,
        remove: diff.remove,
        nextManifest,
        expectedRevision: remoteManifest ? (remoteManifest.revision ?? null) : null,
      },
      deps.signal ? { signal: deps.signal } : undefined,
    );
    if (!up.ok) return fromBackupError(up.error);
    finalManifest = up.value.manifest;
    receipt = up.value;
  }

  await persistSyncState(deps.syncStateStore, existingState, deps, {
    baseManifest: finalManifest,
    tombstones: existingState?.tombstones ?? [],
    pendingConflicts: existingState?.pendingConflicts ?? [],
  });

  return ok({
    strategy: "push_overwrite",
    status: "synced",
    baseManifest: finalManifest,
    ...(receipt ? { receipt } : {}),
  });
}
