import type { Clock } from "@vnote/shared";
import type { AppBackupService } from "./appBackupService";
import type { BackupDestination, DestResult, RemotePullSummary, SyncOutcome } from "../domain/destination";
import { IdleBackupScheduler, type IdleSyncStatus } from "./idleScheduler";

export type UnifiedBackupState = "idle" | "syncing" | "ok" | "retrying" | "error";
export type UnifiedBackupStatus = { state: UnifiedBackupState; lastSyncAt: number | null; message?: string };

/**
 * Une el servicio de respaldo/sincronización unificado, el destino elegido y los planificadores
 * de subida tras dejar de escribir (~6 s) y revisión periódica en segundo plano (~30 s).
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
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private lastRemoteCheckAt: number | null = null;
  private readonly pollIntervalMs: number;

  constructor(
    private d: {
      service: Pick<AppBackupService, "syncTo" | "invalidateWorkspace" | "resetManifestCache">;
      destination: () => Promise<DestResult<BackupDestination>>;
      clock: Clock;
      debounceMs?: number;
      maxWaitMs?: number;
      pollIntervalMs?: number;
      isActive?: () => boolean;
    },
  ) {
    this.pollIntervalMs = d.pollIntervalMs ?? 30_000;
    this.scheduler = new IdleBackupScheduler({
      clock: d.clock,
      debounceMs: d.debounceMs ?? 6_000,
      maxWaitMs: d.maxWaitMs ?? 45_000,
      run: async (dirty) => toIdleStatus(await this.run(dirty)),
    });
    this.scheduler.setEnabled(false);
  }

  status(): UnifiedBackupStatus { return this.current; }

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
    this.clearPoll();
    if (on && this.pollIntervalMs > 0) {
      this.pollTimer = setInterval(() => {
        if (this.d.isActive && !this.d.isActive()) return;
        void this.checkRemoteNow({ minIntervalMs: 0 });
      }, this.pollIntervalMs);
    }
  }

  /** Cambió el destino (o sus credenciales): el próximo respaldo compara contra el manifiesto del destino nuevo. */
  destinationChanged(): void {
    this.dest = null;
    this.lastRemoteCheckAt = null;
    this.d.service.resetManifestCache();
  }

  notifyChange(workspaceId: string): void {
    this.d.service.invalidateWorkspace(workspaceId);
    this.scheduler.notifyChange(workspaceId); // apagado: solo acumula; al activarlo se agenda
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

  dispose(): void {
    this.clearPoll();
    this.scheduler.dispose();
  }

  private clearPoll(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private set(s: UnifiedBackupStatus): void {
    this.current = s;
    for (const l of this.listeners) l(s);
  }

  private run(dirty?: ReadonlySet<string>): Promise<SyncOutcome> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.execute(dirty).finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  private async execute(dirty?: ReadonlySet<string>): Promise<SyncOutcome> {
    this.set({ ...this.current, state: "syncing" });
    let dest: Awaited<ReturnType<typeof this.d.destination>>;
    try {
      dest = this.dest ? ({ ok: true, value: this.dest } as const) : await this.d.destination();
    } catch (e) {
      dest = { ok: false, error: { kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true } };
    }
    if (dest.ok) this.dest = dest.value;
    if (!dest.ok) {
      this.set({ state: dest.error.retryable && this.continuous ? "retrying" : "error", lastSyncAt: this.current.lastSyncAt, message: dest.error.message });
      return { status: "failed", error: dest.error };
    }
    let outcome: SyncOutcome;
    try {
      outcome = await this.d.service.syncTo(dest.value, dirty ? { dirtyWorkspaceIds: dirty } : {});
    } catch (e) {
      const error = { kind: "UNKNOWN" as const, message: e instanceof Error ? e.message : String(e), retryable: true };
      this.set({ state: this.continuous ? "retrying" : "error", lastSyncAt: this.current.lastSyncAt, message: error.message });
      return { status: "failed", error };
    }
    if (outcome.status === "success" || outcome.status === "unchanged") {
      this.set({ state: "ok", lastSyncAt: this.d.clock.now() });
      if (outcome.pulled) {
        for (const l of this.remoteListeners) l(outcome.pulled);
      }
    } else if (outcome.status === "failed") {
      this.set({ state: outcome.error.retryable && this.continuous ? "retrying" : "error", lastSyncAt: this.current.lastSyncAt, message: outcome.error.message });
    } else {
      this.set({ ...this.current, state: "idle" });
    }
    return outcome;
  }
}

function toIdleStatus(o: SyncOutcome): IdleSyncStatus {
  if (o.status === "success") return "success";
  if (o.status === "unchanged" || o.status === "cancelled") return "unchanged";
  return o.error.retryable ? "retryable_error" : "fatal_error";
}
