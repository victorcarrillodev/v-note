import type { Clock } from "@vnote/shared";
import {
  sha256Hex,
  validateRemoteManifest,
  type BackupDestination,
  type DestResult,
  type FileChange,
  type RemoteManifest,
  type RemotePullSummary,
  type SyncOutcome,
  type SyncReceipt,
} from "../domain/destination";
import {
  computeThreeWayMerge,
  SUPPORTED_SYNC_FORMAT_VERSION,
  type ConflictCopy,
  type MergePlan,
  type SyncWarning,
} from "../domain/syncMerge";
import type { BackupError } from "../ports/http";
import type { ConflictRecord, LocalSyncState, SyncStateStore } from "../ports/syncStatePort";
import { filterBaseSnapshotFiles } from "../ports/syncStatePort";
import { filterLiveConflicts } from "./conflictReview";
import { parsePortablePreferences } from "../domain/portablePrefs";
import type { AppBackupService } from "./appBackupService";
import type { ApplyRemoteSyncResult } from "./applyRemoteSync";
import { IdleBackupScheduler, type IdleSyncStatus } from "./idleScheduler";

export type UnifiedBackupState =
  | "disconnected"
  | "idle"
  | "syncing"
  | "ok"
  | "offline_pending"
  | "conflict"
  | "retrying"
  | "paused_auth"
  | "paused_quota"
  | "paused_version"
  | "error";

export type UnifiedBackupStatus = {
  state: UnifiedBackupState;
  lastSyncAt: number | null;
  message?: string;
  pendingConflicts?: ConflictRecord[];
  warnings?: SyncWarning[];
  retryAt?: number;
};

export type BidirectionalSyncDeps = {
  syncState: SyncStateStore;
  buildLocalState: AppBackupService["buildLocalState"];
  buildManifestV4: AppBackupService["buildManifestV4"];
  applyRemote: (plan: MergePlan) => Promise<ApplyRemoteSyncResult>;
  supportedFormatVersion?: number;
  defaultDeviceName?: string;
  deviceIdFactory?: () => string;
};

const DEFAULT_FOCUS_COOLDOWN_MS = 30_000;
const DEFAULT_POLL_INTERVAL_MS = 150_000;
const DEFAULT_BACKOFF_DELAYS_MS = [30_000, 60_000, 120_000, 300_000, 900_000] as const;
const MAX_REF_CONFLICT_ATTEMPTS = 3;
const PAGE_DATA_RE = /^workspaces\/[^/]+\/data\/[^/]+\.json$/;
const dec = new TextDecoder();

/**
 * Une el servicio de respaldo unificado, el destino elegido y el planificador de sincronización bidireccional.
 * Soporta el modo push heredado cuando no se pasa `bidirectional`, y sincronización completa cuando se configura.
 */
export class UnifiedBackupController {
  private scheduler: IdleBackupScheduler;
  private current: UnifiedBackupStatus = { state: "idle", lastSyncAt: null };
  private listeners = new Set<(s: UnifiedBackupStatus) => void>();
  private remoteListeners = new Set<(s: RemotePullSummary) => void>();
  private continuous = false;
  /** Evita dos sincronizaciones simultáneas al pulsar el botón durante una automática. */
  private inFlight: Promise<SyncOutcome> | null = null;
  /** El destino conserva estado (ids remotos): se reutiliza hasta que cambie la configuración. */
  private dest: BackupDestination | null = null;
  private lastCheckAt: number | null = null;
  private lastRemoteCheckAt: number | null = null;
  private hasPendingLocalChanges = false;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private disposed = false;

  private readonly focusCooldownMs: number;
  private readonly pollIntervalMs: number | null;
  private readonly backoffDelaysMs: readonly number[];

  constructor(
    private d: {
      service: Pick<AppBackupService, "syncTo" | "invalidateWorkspace" | "resetManifestCache">;
      destination: () => Promise<DestResult<BackupDestination>>;
      clock: Clock;
      debounceMs?: number;
      maxWaitMs?: number;
      bidirectional?: BidirectionalSyncDeps;
      focusCooldownMs?: number;
      pollIntervalMs?: number | null;
      backoffDelaysMs?: readonly number[];
      isActive?: () => boolean;
    },
  ) {
    this.focusCooldownMs = d.focusCooldownMs ?? DEFAULT_FOCUS_COOLDOWN_MS;
    this.pollIntervalMs =
      d.pollIntervalMs !== undefined
        ? d.pollIntervalMs
        : d.bidirectional
          ? DEFAULT_POLL_INTERVAL_MS
          : null;
    this.backoffDelaysMs = d.backoffDelaysMs ?? DEFAULT_BACKOFF_DELAYS_MS;

    this.scheduler = new IdleBackupScheduler({
      clock: d.clock,
      ...(d.debounceMs !== undefined ? { debounceMs: d.debounceMs } : {}),
      ...(d.maxWaitMs !== undefined ? { maxWaitMs: d.maxWaitMs } : {}),
      run: async (dirty) => {
        const outcome = await this.run(dirty);
        if (this.d.bidirectional) {
          // El backoff en modo bidireccional lo gestiona `retryTimer` del controlador.
          return outcome.status === "failed" && !outcome.error.retryable ? "fatal_error" : "unchanged";
        }
        return toIdleStatus(outcome);
      },
    });
    this.scheduler.setEnabled(false);
  }

  status(): UnifiedBackupStatus {
    return this.current;
  }

  onStatus(cb: (s: UnifiedBackupStatus) => void): () => void {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }

  /** Suscribe un aviso cuando la sincronización trae cambios remotos desde otra PC (espacios o páginas). */
  onRemoteApplied(cb: (summary: RemotePullSummary) => void): () => void {
    this.remoteListeners.add(cb);
    return () => void this.remoteListeners.delete(cb);
  }

  setContinuous(on: boolean): void {
    this.continuous = on;
    this.scheduler.setEnabled(on);
    if (on) {
      this.schedulePoll();
    } else {
      this.clearPollTimer();
      this.clearRetryTimer();
    }
  }

  /** Cambió el destino (o sus credenciales): el próximo ciclo compara contra el manifiesto del destino nuevo. */
  destinationChanged(): void {
    this.dest = null;
    this.lastCheckAt = null;
    this.lastRemoteCheckAt = null;
    this.retryAttempt = 0;
    this.clearRetryTimer();
    this.d.service.resetManifestCache();
  }

  notifyChange(workspaceId: string): void {
    this.hasPendingLocalChanges = true;
    this.d.service.invalidateWorkspace(workspaceId);
    this.scheduler.notifyChange(workspaceId);
  }

  notifyPreferencesChange(): void {
    this.hasPendingLocalChanges = true;
    this.scheduler.notifyChange("__preferences__");
  }

  async onAppStart(): Promise<SyncOutcome | null> {
    if (!this.continuous) return null;
    return this.syncNow();
  }

  async onWindowFocus(): Promise<SyncOutcome | null> {
    if (!this.continuous || this.isPaused()) return null;
    const now = this.d.clock.now();
    if (this.lastCheckAt !== null && now - this.lastCheckAt < this.focusCooldownMs) {
      return null;
    }
    return this.syncNow();
  }

  /** Al volver la red, reintenta de inmediato si estaba pendiente sin conexión o reintentando. */
  async notifyOnline(): Promise<SyncOutcome | null> {
    if (!this.continuous || this.isPaused()) return null;
    if (this.current.state !== "offline_pending" && this.current.state !== "retrying") return null;
    this.retryAttempt = 0;
    this.clearRetryTimer();
    return this.syncNow();
  }

  /**
   * Hidrata `pendingConflicts` desde `syncState` como única fuente de verdad (RF-106).
   * Si se aporta `isAlive`, descarta los avisos cuya copia ya no exista o esté en papelera.
   */
  async hydratePendingConflicts(isAlive?: (rec: ConflictRecord) => Promise<boolean>): Promise<ConflictRecord[]> {
    const bi = this.d.bidirectional;
    if (!bi) return this.current.pendingConflicts ?? [];
    const st = await bi.syncState.load();
    if (!st) return [];
    let live = st.pendingConflicts ?? [];
    if (isAlive && live.length > 0) {
      const kept: ConflictRecord[] = [];
      for (const rec of live) {
        if (await isAlive(rec)) kept.push(rec);
      }
      if (kept.length !== live.length) {
        live = kept;
        await bi.syncState.save({ ...st, pendingConflicts: live });
      }
    }
    this.applyPendingConflicts(live);
    return live;
  }

  /** Añade conflictos pendientes sin duplicar, los persiste y actualiza el estado. */
  async addPendingConflicts(records: readonly ConflictRecord[]): Promise<void> {
    if (records.length === 0) return;
    const bi = this.d.bidirectional;
    const existing = this.current.pendingConflicts ?? [];
    const byId = new Map<string, ConflictRecord>();
    for (const r of existing) byId.set(r.conflictPageId, r);
    for (const r of records) byId.set(r.conflictPageId, r);
    const merged = [...byId.values()];
    if (bi) {
      const st = await bi.syncState.load();
      if (st) await bi.syncState.save({ ...st, pendingConflicts: merged });
    }
    this.applyPendingConflicts(merged);
  }

  /** Elimina un conflicto pendiente por id o conflictPageId y actualiza estado e insignia. */
  async removeConflict(conflictId: string): Promise<void> {
    const bi = this.d.bidirectional;
    const st = bi ? await bi.syncState.load() : null;
    const base = st?.pendingConflicts ?? this.current.pendingConflicts ?? [];
    const next = base.filter((c) => c.id !== conflictId && c.conflictPageId !== conflictId);
    if (bi && st) {
      await bi.syncState.save({ ...st, pendingConflicts: next });
    }
    this.applyPendingConflicts(next);
  }

  /** Descarta todos los conflictos pendientes y actualiza estado e insignia. */
  async clearConflicts(): Promise<void> {
    const bi = this.d.bidirectional;
    const st = bi ? await bi.syncState.load() : null;
    if (bi && st) {
      await bi.syncState.save({ ...st, pendingConflicts: [] });
    }
    this.applyPendingConflicts([]);
  }

  private applyPendingConflicts(next: ConflictRecord[]): void {
    const prevState = this.current.state;
    let nextState = prevState;
    if (next.length === 0 && prevState === "conflict") {
      nextState = this.current.lastSyncAt !== null ? "ok" : "idle";
    } else if (next.length > 0 && (prevState === "idle" || prevState === "ok")) {
      nextState = "conflict";
    }
    const prevIds = (this.current.pendingConflicts ?? []).map((c) => c.id).join("\0");
    const nextIds = next.map((c) => c.id).join("\0");
    if (nextState === prevState && prevIds === nextIds) return;
    const { pendingConflicts: _prev, ...rest } = this.current;
    this.set({
      ...rest,
      state: nextState,
      ...(next.length > 0 ? { pendingConflicts: next } : {}),
    });
  }

  /** RF-104: al cerrar la app sube lo pendiente; sin cambios sin subir (o en pausa) no hace nada. */
  async flushOnClose(): Promise<SyncOutcome | null> {
    if (!this.continuous || this.isPaused() || !this.hasPendingLocalChanges) return null;
    return this.syncNow();
  }

  async syncNow(): Promise<SyncOutcome> {
    this.lastRemoteCheckAt = this.d.clock.now();
    return this.run();
  }

  /**
   * Revisa cambios remotos si el modo continuo está activo y no hay otra sincronización en vuelo,
   * respetando un enfriamiento mínimo (por defecto 5 s) ante ráfagas de foco/visibilidad.
   */
  async checkRemoteNow(opts: { minIntervalMs?: number } = {}): Promise<SyncOutcome | null> {
    if (!this.continuous || this.inFlight) return null;
    const minInterval = opts.minIntervalMs ?? 5_000;
    const now = this.d.clock.now();
    if (minInterval > 0 && this.lastRemoteCheckAt !== null && now - this.lastRemoteCheckAt < minInterval) {
      return null;
    }
    this.lastRemoteCheckAt = now;
    return this.run();
  }

  async runBidirectionalSync(): Promise<SyncOutcome> {
    return this.run();
  }

  dispose(): void {
    this.disposed = true;
    this.scheduler.dispose();
    this.clearPollTimer();
    this.clearRetryTimer();
  }

  private isPaused(): boolean {
    return (
      this.current.state === "paused_auth" ||
      this.current.state === "paused_quota" ||
      this.current.state === "paused_version"
    );
  }

  private set(s: UnifiedBackupStatus): void {
    this.current = s;
    for (const l of this.listeners) l(s);
  }

  private clearPollTimer(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private schedulePoll(): void {
    this.clearPollTimer();
    if (this.disposed || !this.continuous) return;
    if (this.pollIntervalMs === null || this.pollIntervalMs <= 0) return;
    if (this.isPaused()) return;
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      if (this.d.bidirectional) {
        void this.runLightPoll();
      } else {
        if (!this.d.isActive || this.d.isActive()) {
          void this.checkRemoteNow({ minIntervalMs: 0 });
        }
        this.schedulePoll();
      }
    }, this.pollIntervalMs);
  }

  private async runLightPoll(): Promise<void> {
    if (this.disposed || !this.continuous || !this.d.bidirectional) return;
    if (this.isPaused()) return;

    if (!this.inFlight) {
      const destRes = await this.resolveDestination();
      if (!destRes.ok) {
        this.applyBidirectionalError(destRes.error);
        this.schedulePoll();
        return;
      }
      let readRes: DestResult<RemoteManifest | null>;
      try {
        readRes = await destRes.value.readManifest();
      } catch (e) {
        readRes = {
          ok: false,
          error: { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true },
        };
      }
      this.lastCheckAt = this.d.clock.now();
      if (!readRes.ok) {
        this.applyBidirectionalError(readRes.error);
        this.schedulePoll();
        return;
      }
      const supportedVersion = this.d.bidirectional.supportedFormatVersion ?? SUPPORTED_SYNC_FORMAT_VERSION;
      if (readRes.value !== null) {
        const valid = validateRemoteManifest(readRes.value, supportedVersion);
        if (!valid.ok) {
          this.applyBidirectionalError(valid.error);
          return;
        }
      }
      const state = await this.d.bidirectional.syncState.load();
      const baseManifest = state?.baseManifest ?? null;
      if (this.hasPendingLocalChanges || hasRemoteManifestChanged(baseManifest, readRes.value)) {
        await this.syncNow();
      }
    }
    this.schedulePoll();
  }

  private run(dirty?: ReadonlySet<string>): Promise<SyncOutcome> {
    if (this.inFlight) return this.inFlight;
    const exec = this.d.bidirectional
      ? this.executeBidirectional(this.d.bidirectional, dirty)
      : this.executeLegacy(dirty);
    this.inFlight = exec.finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async resolveDestination(): Promise<DestResult<BackupDestination>> {
    try {
      const res = this.dest ? ({ ok: true, value: this.dest } as const) : await this.d.destination();
      if (res.ok) this.dest = res.value;
      return res;
    } catch (e) {
      return {
        ok: false,
        error: { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true },
      };
    }
  }

  private async executeLegacy(dirty?: ReadonlySet<string>): Promise<SyncOutcome> {
    this.set({ ...this.current, state: "syncing" });
    const dest = await this.resolveDestination();
    if (!dest.ok) {
      this.set({
        state: dest.error.retryable && this.continuous ? "retrying" : "error",
        lastSyncAt: this.current.lastSyncAt,
        message: dest.error.message,
      });
      return { status: "failed", error: dest.error };
    }
    let outcome: SyncOutcome;
    try {
      outcome = await this.d.service.syncTo(dest.value, dirty ? { dirtyWorkspaceIds: dirty } : {});
    } catch (e) {
      const error: BackupError = { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true };
      this.set({
        state: this.continuous ? "retrying" : "error",
        lastSyncAt: this.current.lastSyncAt,
        message: error.message,
      });
      return { status: "failed", error };
    }
    if (outcome.status === "success" || outcome.status === "unchanged") {
      this.set({ state: "ok", lastSyncAt: this.d.clock.now() });
      if (outcome.pulled) {
        for (const l of this.remoteListeners) l(outcome.pulled);
      }
    } else if (outcome.status === "failed") {
      this.set({
        state: outcome.error.retryable && this.continuous ? "retrying" : "error",
        lastSyncAt: this.current.lastSyncAt,
        message: outcome.error.message,
      });
    } else {
      this.set({ ...this.current, state: "idle" });
    }
    return outcome;
  }

  private applyBidirectionalError(error: BackupError): void {
    this.clearRetryTimer();
    const keepConflicts = this.current.pendingConflicts?.length
      ? { pendingConflicts: this.current.pendingConflicts }
      : {};
    if (error.kind === "UNSUPPORTED_VERSION") {
      this.clearPollTimer();
      this.set({ state: "paused_version", lastSyncAt: this.current.lastSyncAt, message: error.message, ...keepConflicts });
      return;
    }
    if (error.kind === "AUTH" || error.kind === "NO_PERMISSION") {
      this.clearPollTimer();
      this.set({ state: "paused_auth", lastSyncAt: this.current.lastSyncAt, message: error.message, ...keepConflicts });
      return;
    }
    if (error.kind === "QUOTA_EXCEEDED" || error.kind === "REPO_FULL") {
      this.clearPollTimer();
      this.set({ state: "paused_quota", lastSyncAt: this.current.lastSyncAt, message: error.message, ...keepConflicts });
      return;
    }
    if (error.kind === "OFFLINE" || error.kind === "RATE_LIMIT" || error.kind === "SERVER" || error.retryable) {
      const now = this.d.clock.now();
      let retryAt: number | undefined;
      if (this.continuous && !this.disposed) {
        const delayMs =
          error.retryAt !== undefined
            ? Math.max(0, error.retryAt - now)
            : this.backoffDelaysMs[Math.min(this.retryAttempt, this.backoffDelaysMs.length - 1)]!;
        this.retryAttempt++;
        retryAt = error.retryAt !== undefined ? error.retryAt : now + delayMs;
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          void this.syncNow();
        }, delayMs);
      }
      this.set({
        state: "offline_pending",
        lastSyncAt: this.current.lastSyncAt,
        message: error.message,
        ...(retryAt !== undefined ? { retryAt } : {}),
        ...keepConflicts,
      });
      return;
    }
    this.set({ state: "error", lastSyncAt: this.current.lastSyncAt, message: error.message, ...keepConflicts });
  }

  private async executeBidirectional(
    bi: BidirectionalSyncDeps,
    dirty?: ReadonlySet<string>,
  ): Promise<SyncOutcome> {
    this.clearRetryTimer();
    this.set({
      state: "syncing",
      lastSyncAt: this.current.lastSyncAt,
      ...(this.current.pendingConflicts ? { pendingConflicts: this.current.pendingConflicts } : {}),
    });

    const destRes = await this.resolveDestination();
    if (!destRes.ok) {
      this.applyBidirectionalError(destRes.error);
      return { status: "failed", error: destRes.error };
    }
    const dest = destRes.value;
    const supportedFormatVersion = bi.supportedFormatVersion ?? SUPPORTED_SYNC_FORMAT_VERSION;

    for (let attempt = 1; attempt <= MAX_REF_CONFLICT_ATTEMPTS; attempt++) {
      let manifestRes: DestResult<RemoteManifest | null>;
      try {
        manifestRes = await dest.readManifest();
      } catch (e) {
        const error: BackupError = { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true };
        this.applyBidirectionalError(error);
        return { status: "failed", error };
      }
      this.lastCheckAt = this.d.clock.now();

      if (!manifestRes.ok) {
        this.applyBidirectionalError(manifestRes.error);
        return { status: "failed", error: manifestRes.error };
      }

      const remoteManifest = manifestRes.value;
      if (remoteManifest !== null) {
        const valid = validateRemoteManifest(remoteManifest, supportedFormatVersion);
        if (!valid.ok) {
          this.applyBidirectionalError(valid.error);
          return { status: "failed", error: valid.error };
        }
      }

      const localState: LocalSyncState = (await bi.syncState.load()) ?? {
        deviceId: bi.deviceIdFactory?.() ?? "dev-local",
        deviceName: bi.defaultDeviceName ?? "Equipo",
        destinationFingerprint: null,
        baseManifest: null,
        tombstones: [],
        pendingConflicts: [],
        lastSyncAt: null,
      };

      const changedRemotePaths = collectChangedRemotePaths(localState.baseManifest, remoteManifest);
      let remoteFiles = new Map<string, Uint8Array>();
      if (remoteManifest !== null && changedRemotePaths.length > 0) {
        let dlRes: DestResult<Map<string, Uint8Array>>;
        try {
          dlRes = dest.downloadFiles
            ? await dest.downloadFiles(changedRemotePaths)
            : await dest.downloadAll();
        } catch (e) {
          const error: BackupError = { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true };
          this.applyBidirectionalError(error);
          return { status: "failed", error };
        }
        if (!dlRes.ok) {
          this.applyBidirectionalError(dlRes.error);
          return { status: "failed", error: dlRes.error };
        }
        remoteFiles = dlRes.value;
      }

      const baseFiles = await bi.syncState.loadBaseFiles(dest.kind);
      let localSnap: Awaited<ReturnType<AppBackupService["buildLocalState"]>>;
      try {
        localSnap = await bi.buildLocalState({
          ...(dirty ? { dirtyWorkspaceIds: dirty } : {}),
          baseFiles,
          deviceId: localState.deviceId,
        });
      } catch (e) {
        const error: BackupError = { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true };
        this.applyBidirectionalError(error);
        return { status: "failed", error };
      }

      const nowMs = this.d.clock.now();
      const effectiveRemoteManifest: RemoteManifest = remoteManifest ?? {
        version: 4,
        updatedAt: 0,
        files: {},
      };

      const mergeRes = await computeThreeWayMerge({
        baseFiles,
        base: localState.baseManifest,
        localFiles: localSnap.files,
        localTombstones: localState.tombstones,
        remoteManifest: effectiveRemoteManifest,
        remoteFiles,
        device: { deviceId: localState.deviceId, deviceName: localState.deviceName },
        nowMs,
        supportedFormatVersion,
      });

      if (!mergeRes.ok) {
        this.applyBidirectionalError(mergeRes.error);
        return { status: "failed", error: mergeRes.error };
      }

      const plan = mergeRes.value;
      const deferredPaths = new Set<string>();
      if (plan.toApplyLocally.size > 0 || plan.toDeleteLocally.length > 0 || (plan.pageLosers?.length ?? 0) > 0) {
        try {
          const appliedRes = await bi.applyRemote(plan);
          for (const d of appliedRes?.deferredPages ?? []) deferredPaths.add(d.path);
          const appliedPrefs = plan.toApplyLocally.get("app/preferences.json");
          if (appliedPrefs) {
            try {
              const parsed = parsePortablePreferences(JSON.parse(dec.decode(appliedPrefs)));
              (this.d.service as Partial<AppBackupService>).recordPortablePreferences?.(parsed);
            } catch {
              // ignorar preferencias malformadas
            }
          }
        } catch (e) {
          const error: BackupError = { kind: "INVALID", message: e instanceof Error ? e.message : String(e), retryable: false };
          this.applyBidirectionalError(error);
          return { status: "failed", error };
        }
      }

      const finalFiles = applyPlanToFileMap(localSnap.files, plan);
      const summary = computeSummaryFromFiles(finalFiles, localSnap.summary);
      const tombstonesChanged =
        JSON.stringify(plan.mergedTombstones) !== JSON.stringify(remoteManifest?.tombstones ?? []);
      const needsUpload =
        plan.toUpload.size > 0 ||
        plan.toRemoveRemotely.length > 0 ||
        (remoteManifest === null && finalFiles.size > 0) ||
        (tombstonesChanged && remoteManifest !== null);

      let savedManifest = remoteManifest;
      let receipt: SyncReceipt | null = null;

      if (needsUpload) {
        const nextManifest = await bi.buildManifestV4(finalFiles, remoteManifest, {
          nowMs,
          deviceId: localState.deviceId,
          deviceName: localState.deviceName,
          summary,
          maxFormatVersion: localSnap.maxFormatVersion,
          tombstones: plan.mergedTombstones,
        });

        const put = await buildFileChanges(plan.toUpload, nextManifest, remoteManifest);
        let applyRes: DestResult<SyncReceipt>;
        try {
          applyRes = await dest.applyChanges({
            put,
            remove: plan.toRemoveRemotely,
            nextManifest,
            expectedRevision: remoteManifest?.revision ?? null,
          });
        } catch (e) {
          const error: BackupError = { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true };
          this.applyBidirectionalError(error);
          return { status: "failed", error };
        }

        if (!applyRes.ok) {
          if (applyRes.error.kind === "REF_CONFLICT" && attempt < MAX_REF_CONFLICT_ATTEMPTS) {
            continue;
          }
          this.applyBidirectionalError(applyRes.error);
          return { status: "failed", error: applyRes.error };
        }
        receipt = applyRes.value;
        savedManifest = applyRes.value.manifest;
      }

      // Preservar el punto común previo para páginas diferidas por edición activa:
      // así una resincronización posterior no oculta el cambio remoto ni pisa lo escrito.
      let baseManifestToSave = savedManifest;
      const baseFilesToSave = filterBaseSnapshotFiles(finalFiles);
      if (deferredPaths.size > 0) {
        if (baseManifestToSave) {
          const nextFiles = { ...baseManifestToSave.files };
          for (const p of deferredPaths) {
            const prevEntry = localState.baseManifest?.files[p];
            if (prevEntry) nextFiles[p] = prevEntry;
            else delete nextFiles[p];
          }
          baseManifestToSave = { ...baseManifestToSave, files: nextFiles };
        }
        for (const p of deferredPaths) {
          const prevBytes = baseFiles.get(p);
          if (prevBytes) baseFilesToSave.set(p, new Uint8Array(prevBytes));
          else baseFilesToSave.delete(p);
        }
      }

      await bi.syncState.saveBaseFiles(dest.kind, baseFilesToSave);
      const mergedConflicts = mergeConflictRecords(localState.pendingConflicts, plan.conflicts);
      const pendingConflicts = filterLiveConflicts(mergedConflicts, finalFiles);
      await bi.syncState.save({
        ...localState,
        baseManifest: baseManifestToSave,
        tombstones: plan.mergedTombstones,
        pendingConflicts,
        lastSyncAt: nowMs,
      });

      this.hasPendingLocalChanges = false;
      this.retryAttempt = 0;
      const finalState: UnifiedBackupState = pendingConflicts.length > 0 ? "conflict" : "ok";
      this.set({
        state: finalState,
        lastSyncAt: nowMs,
        ...(pendingConflicts.length > 0 ? { pendingConflicts } : {}),
        ...(plan.warnings.length > 0 ? { warnings: plan.warnings } : {}),
      });
      this.schedulePoll();

      return receipt
        ? { status: "success", receipt }
        : { status: "unchanged", manifest: savedManifest };
    }

    const fallbackErr: BackupError = {
      kind: "REF_CONFLICT",
      message: "El respaldo remoto cambió desde la última sincronización",
      retryable: true,
    };
    this.applyBidirectionalError(fallbackErr);
    return { status: "failed", error: fallbackErr };
  }
}

function toIdleStatus(o: SyncOutcome): IdleSyncStatus {
  if (o.status === "success") return "success";
  if (o.status === "unchanged" || o.status === "cancelled") return "unchanged";
  return o.error.retryable ? "retryable_error" : "fatal_error";
}

function hasRemoteManifestChanged(base: RemoteManifest | null, remote: RemoteManifest | null): boolean {
  if (remote === null) return base !== null;
  if (base === null) return true;
  if (base.revision !== remote.revision) return true;
  if (base.updatedAt !== remote.updatedAt) return true;
  const baseKeys = Object.keys(base.files);
  const remoteKeys = Object.keys(remote.files);
  if (baseKeys.length !== remoteKeys.length) return true;
  for (const key of remoteKeys) {
    if (base.files[key]?.sha256 !== remote.files[key]?.sha256) return true;
  }
  return false;
}

function collectChangedRemotePaths(base: RemoteManifest | null, remote: RemoteManifest | null): string[] {
  if (remote === null) return [];
  const changed: string[] = [];
  for (const path of Object.keys(remote.files).sort()) {
    if (base?.files[path]?.sha256 !== remote.files[path]?.sha256) {
      changed.push(path);
    }
  }
  return changed;
}

function applyPlanToFileMap(localFiles: Map<string, Uint8Array>, plan: MergePlan): Map<string, Uint8Array> {
  const out = new Map(localFiles);
  for (const p of plan.toDeleteLocally) out.delete(p);
  for (const p of plan.toRemoveRemotely) out.delete(p);
  for (const [p, b] of plan.toApplyLocally) out.set(p, b);
  for (const [p, b] of plan.toUpload) out.set(p, b);
  return out;
}

function computeSummaryFromFiles(
  files: Map<string, Uint8Array>,
  fallback: { workspaceCount: number; pageCount: number },
): { workspaceCount: number; pageCount: number } {
  let workspaceCount = fallback.workspaceCount;
  const appWs = files.get("app/workspaces.json");
  if (appWs) {
    try {
      const parsed = JSON.parse(dec.decode(appWs)) as { workspaces?: unknown[] };
      if (Array.isArray(parsed.workspaces)) workspaceCount = parsed.workspaces.length;
    } catch {
      // mantiene fallback
    }
  }
  let pageCount = 0;
  for (const path of files.keys()) {
    if (PAGE_DATA_RE.test(path)) pageCount++;
  }
  return { workspaceCount, pageCount };
}

async function buildFileChanges(
  toUpload: Map<string, Uint8Array>,
  nextManifest: RemoteManifest,
  prevManifest: RemoteManifest | null,
): Promise<FileChange[]> {
  const put: FileChange[] = [];
  for (const path of [...toUpload.keys()].sort()) {
    const bytes = toUpload.get(path)!;
    const entry = nextManifest.files[path];
    const prevEntry = prevManifest?.files[path];
    put.push({
      path,
      bytes,
      sha256: entry?.sha256 ?? (await sha256Hex(bytes)),
      size: bytes.byteLength,
      ...(prevEntry?.remoteId ? { remoteId: prevEntry.remoteId } : {}),
    });
  }
  return put;
}

function mergeConflictRecords(
  existing: readonly ConflictRecord[],
  added: readonly ConflictCopy[],
): ConflictRecord[] {
  const byId = new Map<string, ConflictRecord>();
  for (const rec of existing) byId.set(rec.conflictPageId, rec);
  for (const c of added) {
    byId.set(c.conflictPageId, {
      id: c.conflictPageId,
      workspaceId: c.workspaceId,
      originalPageId: c.originalPageId,
      conflictPageId: c.conflictPageId,
      title: c.title,
      sourceDeviceName: c.sourceDeviceName,
      conflictAt: c.conflictAt,
    });
  }
  return [...byId.values()];
}
