import { stableJson, type Clock } from "@vnote/shared";
import type { AssetStore, CustomAccent } from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import {
  diffManifest,
  syncWithDestination,
  type BackupDestination,
  type RemoteManifest,
  type SyncOutcome,
  type Tombstone,
} from "../domain/destination";
import {
  extractPortablePreferences,
  parsePortablePreferences,
  PORTABLE_PREFERENCE_KEYS,
  type PortablePreferenceKey,
  type PortablePreferencesPayload,
} from "../domain/portablePrefs";
import { FORMAT_VERSION, serializeWorkspace } from "../domain/serialize";
import { mergeTombstones } from "../domain/tombstones";
import type { Skipped } from "./runBackup";

const enc = new TextEncoder();

export type UnifiedWorkspaceMeta = {
  id: string;
  name: string;
  isCaptureDefault: boolean;
  color?: CustomAccent;
};

export type UnifiedAppMetadata = {
  version: 3 | 4;
  workspaces: UnifiedWorkspaceMeta[];
};

export type UnifiedSnapshot = {
  files: Map<string, Uint8Array>;
  skipped: Skipped;
};

export type LocalBackupState = UnifiedSnapshot & {
  summary: { workspaceCount: number; pageCount: number };
  maxFormatVersion: number;
};

export type BuildManifestV4Options = {
  nowMs?: number;
  revision?: string;
  deviceId?: string;
  deviceName?: string;
  summary?: { workspaceCount: number; pageCount: number };
  maxFormatVersion?: number;
  tombstones?: readonly Tombstone[];
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Coordina el respaldo unificado de toda la aplicación (todos los espacios + preferencias portables)
 * usando caché incremental por espacio para no re-serializar espacios que no cambiaron.
 */
export class AppBackupService {
  private workspaceCache = new Map<string, { files: Map<string, Uint8Array>; skipped: Skipped; pageCount: number }>();
  private lastManifest: RemoteManifest | null | undefined = undefined;
  private prefCache = new Map<PortablePreferenceKey, { valueJson: string; updatedAt: number; deviceId: string }>();

  constructor(
    private d: {
      workspaces: WorkspaceManager;
      assetsFor: (location: string) => AssetStore;
      clock: Clock;
      preferences?: () => Record<string, unknown>;
      portablePreferences?: () => PortablePreferencesPayload | Record<string, unknown>;
      device?: { deviceId: string; deviceName: string };
      tombstones?: () => readonly Tombstone[];
    },
  ) {}

  /** Invalida la caché de un espacio concreto (o de todos si no se indica id). */
  invalidateWorkspace(workspaceId?: string): void {
    if (workspaceId === undefined) this.workspaceCache.clear();
    else this.workspaceCache.delete(workspaceId);
  }

  /** Reinicia la caché de manifiesto (p. ej. al cambiar de destino). */
  resetManifestCache(): void {
    this.lastManifest = undefined;
  }

  /** Registra marcas de tiempo de preferencias aplicadas desde remoto para evitar re-subidas redundantes. */
  recordPortablePreferences(payload: PortablePreferencesPayload): void {
    for (const key of PORTABLE_PREFERENCE_KEYS) {
      const entry = payload.entries[key];
      if (!entry) {
        this.prefCache.delete(key);
        continue;
      }
      this.prefCache.set(key, {
        valueJson: stableJson(entry.value),
        updatedAt: entry.updatedAt,
        deviceId: entry.deviceId,
      });
    }
  }

  private buildPortablePreferencesBytes(nowMs: number): Uint8Array | null {
    const deviceId = this.d.device?.deviceId ?? "local";
    if (this.d.portablePreferences) {
      const raw = this.d.portablePreferences();
      if (isRecord(raw) && raw.version === 2 && isRecord(raw.entries)) {
        const parsed = parsePortablePreferences(raw, nowMs, deviceId);
        this.recordPortablePreferences(parsed);
        return enc.encode(stableJson(parsed));
      }
      return this.encodeStablePortablePrefs(raw, nowMs, deviceId);
    }
    if (this.d.preferences) {
      return this.encodeStablePortablePrefs(this.d.preferences(), nowMs, deviceId);
    }
    return null;
  }

  private encodeStablePortablePrefs(
    raw: Record<string, unknown>,
    nowMs: number,
    deviceId: string,
  ): Uint8Array {
    const extracted = extractPortablePreferences(raw, nowMs, deviceId);
    const entries: PortablePreferencesPayload["entries"] = {};
    for (const key of PORTABLE_PREFERENCE_KEYS) {
      const entry = extracted.entries[key];
      if (!entry) {
        this.prefCache.delete(key);
        continue;
      }
      const valueJson = stableJson(entry.value);
      const cached = this.prefCache.get(key);
      if (cached && cached.valueJson === valueJson) {
        entries[key] = { value: entry.value, updatedAt: cached.updatedAt, deviceId: cached.deviceId };
      } else {
        this.prefCache.set(key, { valueJson, updatedAt: entry.updatedAt, deviceId: entry.deviceId });
        entries[key] = entry;
      }
    }
    return enc.encode(stableJson({ version: 2 as const, entries }));
  }

  async buildLocalState(
    opts: { maxAssetBytes?: number; dirtyWorkspaceIds?: ReadonlySet<string> } = {},
  ): Promise<LocalBackupState> {
    const listRes = await this.d.workspaces.list();
    if (!listRes.ok) throw new Error(listRes.error.message);
    const workspaces = listRes.value;

    const files = new Map<string, Uint8Array>();
    const skipped: Skipped = [];
    const nowMs = this.d.clock.now();

    const appMeta: UnifiedAppMetadata = {
      version: 3,
      workspaces: workspaces.map((w) => ({
        id: w.id,
        name: w.name,
        isCaptureDefault: w.isCaptureDefault,
        ...(w.color ? { color: w.color } : {}),
      })),
    };
    files.set("app/workspaces.json", enc.encode(stableJson(appMeta)));

    const prefsBytes = this.buildPortablePreferencesBytes(nowMs);
    if (prefsBytes) {
      files.set("app/preferences.json", prefsBytes);
    }

    const activeIds = new Set(workspaces.map((w) => w.id));
    for (const cachedId of this.workspaceCache.keys()) {
      if (!activeIds.has(cachedId)) this.workspaceCache.delete(cachedId);
    }

    let pageCount = 0;
    for (const ws of workspaces) {
      const mustRebuild =
        !this.workspaceCache.has(ws.id) ||
        opts.dirtyWorkspaceIds === undefined ||
        opts.dirtyWorkspaceIds.has(ws.id);

      let entry = this.workspaceCache.get(ws.id);
      if (mustRebuild || !entry) {
        const opened = await this.d.workspaces.open(ws.id);
        if (!opened.ok) throw new Error(opened.error.message);
        const snap = await serializeWorkspace(
          { store: opened.value.store, assets: this.d.assetsFor(ws.location) },
          { id: ws.id, name: ws.name },
          opts.maxAssetBytes === undefined ? {} : { maxAssetBytes: opts.maxAssetBytes },
        );
        entry = { files: snap.files, skipped: snap.skipped, pageCount: snap.pageCount };
        this.workspaceCache.set(ws.id, entry);
      }

      pageCount += entry.pageCount;
      for (const [relPath, bytes] of entry.files) {
        files.set(`workspaces/${ws.id}/${relPath}`, bytes);
      }
      skipped.push(...entry.skipped);
    }

    return {
      files,
      skipped,
      summary: { workspaceCount: workspaces.length, pageCount },
      maxFormatVersion: FORMAT_VERSION,
    };
  }

  async buildSnapshot(
    opts: { maxAssetBytes?: number; dirtyWorkspaceIds?: ReadonlySet<string> } = {},
  ): Promise<UnifiedSnapshot> {
    const state = await this.buildLocalState(opts);
    return { files: state.files, skipped: state.skipped };
  }

  async buildManifestV4(
    files: Map<string, Uint8Array>,
    prev: RemoteManifest | null,
    opts: BuildManifestV4Options = {},
  ): Promise<RemoteManifest> {
    const nowMs = opts.nowMs ?? this.d.clock.now();
    const diff = await diffManifest(files, prev, nowMs);
    const deviceId = opts.deviceId ?? this.d.device?.deviceId;
    const deviceName = opts.deviceName ?? this.d.device?.deviceName;
    const rawTombstones = opts.tombstones ?? this.d.tombstones?.() ?? [];
    const tombstones = mergeTombstones(rawTombstones, [], nowMs);

    return {
      version: 4,
      maxFormatVersion: opts.maxFormatVersion ?? FORMAT_VERSION,
      ...(opts.revision !== undefined ? { revision: opts.revision } : {}),
      updatedAt: nowMs,
      ...(deviceId !== undefined ? { deviceId } : {}),
      ...(deviceName !== undefined ? { deviceName } : {}),
      ...(opts.summary !== undefined ? { summary: opts.summary } : {}),
      tombstones,
      files: diff.nextManifest.files,
    };
  }

  async syncTo(
    destination: BackupDestination,
    opts: { maxAssetBytes?: number; dirtyWorkspaceIds?: ReadonlySet<string>; signal?: AbortSignal } = {},
  ): Promise<SyncOutcome> {
    const snap = await this.buildSnapshot(opts);
    const outcome = await syncWithDestination(destination, snap.files, this.d.clock.now(), {
      ...(this.lastManifest !== undefined ? { cachedManifest: this.lastManifest } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (outcome.status === "success") this.lastManifest = outcome.receipt.manifest;
    else if (outcome.status === "unchanged") this.lastManifest = outcome.manifest;
    return outcome;
  }
}
