import { stableJson, type Clock } from "@vnote/shared";
import type { AssetStore, CustomAccent } from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import {
  diffManifest,
  downloadSelectedFiles,
  sha256Hex,
  syncWithDestination,
  type BackupDestination,
  type RemoteManifest,
  type RemotePullSummary,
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
import { DICTIONARY_PATH, WORKSPACE_DICTIONARY_FILE } from "../domain/syncMerge";
import { serializeWordList } from "@vnote/modules/spellcheck";
import { restoreAsNewWorkspace } from "./restoreFlows";
import type { Skipped } from "./runBackup";
import { applyWorkspacePatch, parsePageFile, saveConflictCopyPage } from "./workspacePatch";

const enc = new TextEncoder();
const dec = new TextDecoder();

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
  appMeta: UnifiedAppMetadata;
};

export type SyncedBaseManifest = RemoteManifest & {
  workspaces?: UnifiedWorkspaceMeta[];
};

export type BaseManifestStore = {
  load: () => SyncedBaseManifest | null;
  save: (manifest: SyncedBaseManifest | null) => void;
};

/** Claves de preferencias estrictamente locales al dispositivo que nunca deben pisarse desde otra PC. */
const DEVICE_LOCAL_PREF_KEYS = new Set(["backup_unified"]);

function filterPortablePreferences(prefs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(prefs)) {
    if (!DEVICE_LOCAL_PREF_KEYS.has(k)) out[k] = v;
  }
  return out;
}

/**
 * Rutas canónicas necesarias para reconstruir/sincronizar SQLite (omite `.md` y `trash.json` derivados).
 */
function isCanonicalSyncPath(path: string): boolean {
  if (path === "app/workspaces.json" || path === "app/preferences.json" || path === DICTIONARY_PATH) return true;
  if (!path.startsWith("workspaces/")) return false;
  const slash = path.indexOf("/", "workspaces/".length);
  if (slash === -1) return false;
  const rel = path.slice(slash + 1);
  return (
    rel === "workspace.json" ||
    rel === "page-defaults.json" ||
    rel === WORKSPACE_DICTIONARY_FILE ||
    rel === "reminders.json" ||
    rel === "tags.json" ||
    rel === "asset-notes.json" ||
    rel === "stickies.json" ||
    rel === "diagram-defaults.json" ||
    (rel.startsWith("databases/") && rel.endsWith(".json")) ||
    (rel.startsWith("data/") && rel.endsWith(".json")) ||
    rel.startsWith("assets/")
  );
}

function manifestsHaveSameFiles(a: RemoteManifest, b: RemoteManifest): boolean {
  const aKeys = Object.keys(a.files);
  const bKeys = Object.keys(b.files);
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    if (a.files[k]?.sha256 !== b.files[k]?.sha256) return false;
  }
  return true;
}

function sameHashesAsManifest(localHashes: ReadonlyMap<string, string>, remote: RemoteManifest): boolean {
  const rKeys = Object.keys(remote.files);
  if (localHashes.size !== rKeys.length) return false;
  for (const k of rKeys) {
    if (localHashes.get(k) !== remote.files[k]?.sha256) return false;
  }
  return true;
}

async function computeHashes(files: ReadonlyMap<string, Uint8Array>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const [p, b] of files) out.set(p, await sha256Hex(b));
  return out;
}

async function isWorkspaceEmpty(mgr: WorkspaceManager, id: string): Promise<boolean> {
  const opened = await mgr.open(id);
  if (!opened.ok) return false;
  try {
    const rows = await opened.value.store.query<{ n: number }>("SELECT count(*) AS n FROM pages");
    return (rows[0]?.n ?? 0) === 0;
  } catch {
    return false;
  }
}

function hasRemotePullChanges(p: RemotePullSummary): boolean {
  return p.workspacesChanged || p.touchedWorkspaceIds.length > 0 || p.conflictCopiesCreated.length > 0;
}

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
  private baseManifest: SyncedBaseManifest | null | undefined = undefined;
  private prefCache = new Map<PortablePreferenceKey, { valueJson: string; updatedAt: number; deviceId: string }>();

  constructor(
    private d: {
      workspaces: WorkspaceManager;
      assetsFor: (location: string) => AssetStore;
      clock: Clock;
      preferences?: () => Record<string, unknown>;
      /** Palabras del diccionario personal (global del usuario); sin esto o con `null` (nunca se usó) no se escribe el archivo. */
      personalDictionary?: () => readonly string[] | null;
      portablePreferences?: () => PortablePreferencesPayload | Record<string, unknown>;
      onRemotePreferences?: (preferences: Record<string, unknown>) => void;
      manifestStore?: BaseManifestStore;
      device?: { deviceId: string; deviceName: string };
      tombstones?: () => readonly Tombstone[];
    },
  ) {}

  private getBase(): SyncedBaseManifest | null {
    if (this.baseManifest === undefined) {
      this.baseManifest = this.d.manifestStore?.load() ?? null;
    }
    return this.baseManifest;
  }

  private setBase(next: SyncedBaseManifest | null): void {
    this.baseManifest = next;
    this.d.manifestStore?.save(next);
  }

  /** Invalida la caché de un espacio concreto (o de todos si no se indica id). */
  invalidateWorkspace(workspaceId?: string): void {
    if (workspaceId === undefined) this.workspaceCache.clear();
    else this.workspaceCache.delete(workspaceId);
  }

  /** Reinicia la caché de manifiesto base (p. ej. al cambiar de destino). */
  resetManifestCache(): void {
    this.setBase(null);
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

  /**
   * Precarga la caché de preferencias portables desde los bytes base de `app/preferences.json`
   * (p. ej. tras reiniciar la app) para no regenerar `updatedAt` si los valores no cambiaron.
   */
  seedPortablePreferencesFromBytes(bytes: Uint8Array | undefined): void {
    if (!bytes) return;
    try {
      const raw = JSON.parse(dec.decode(bytes)) as unknown;
      if (!isRecord(raw) || raw.version !== 2 || !isRecord(raw.entries)) return;
      const parsed = parsePortablePreferences(raw, 0, "");
      for (const key of PORTABLE_PREFERENCE_KEYS) {
        if (this.prefCache.has(key)) continue;
        const entry = parsed.entries[key];
        if (!entry) continue;
        this.prefCache.set(key, {
          valueJson: stableJson(entry.value),
          updatedAt: entry.updatedAt,
          deviceId: entry.deviceId,
        });
      }
    } catch {
      // Base corrupta o incompatible: se ignora sin abortar
    }
  }

  private buildPortablePreferencesBytes(nowMs: number, deviceIdOverride?: string): Uint8Array | null {
    const deviceId = deviceIdOverride ?? this.d.device?.deviceId ?? "local";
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
    opts: {
      maxAssetBytes?: number;
      dirtyWorkspaceIds?: ReadonlySet<string>;
      baseFiles?: ReadonlyMap<string, Uint8Array>;
      deviceId?: string;
    } = {},
  ): Promise<LocalBackupState> {
    const listRes = await this.d.workspaces.list();
    if (!listRes.ok) throw new Error(listRes.error.message);
    const workspaces = listRes.value;

    const files = new Map<string, Uint8Array>();
    const skipped: Skipped = [];
    const nowMs = this.d.clock.now();

    const appMeta: UnifiedAppMetadata = {
      version: 4,
      workspaces: [...workspaces]
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((w) => ({
          id: w.id,
          name: w.name,
          isCaptureDefault: w.isCaptureDefault,
          ...(w.color ? { color: w.color } : {}),
        })),
    };
    files.set("app/workspaces.json", enc.encode(stableJson(appMeta)));

    this.seedPortablePreferencesFromBytes(opts.baseFiles?.get("app/preferences.json"));
    const prefsBytes = this.buildPortablePreferencesBytes(nowMs, opts.deviceId);
    if (prefsBytes) {
      files.set("app/preferences.json", prefsBytes);
    }

    const words = this.d.personalDictionary?.();
    if (words) files.set(DICTIONARY_PATH, enc.encode(serializeWordList(words)));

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
      appMeta,
      summary: { workspaceCount: workspaces.length, pageCount },
      maxFormatVersion: FORMAT_VERSION,
    };
  }

  async buildSnapshot(
    opts: {
      maxAssetBytes?: number;
      dirtyWorkspaceIds?: ReadonlySet<string>;
      baseFiles?: ReadonlyMap<string, Uint8Array>;
    } = {},
  ): Promise<UnifiedSnapshot> {
    const state = await this.buildLocalState(opts);
    return { files: state.files, skipped: state.skipped, appMeta: state.appMeta };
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
    if (opts.signal?.aborted) return { status: "cancelled" };

    // Siempre leemos el manifiesto remoto primero (pull-before-push) para detectar cambios hechos en otras PCs.
    const read = await destination.readManifest(opts.signal);
    if (!read.ok) return { status: "failed", error: read.error };
    const remoteManifest = read.value;
    if (opts.signal?.aborted) return { status: "cancelled" };

    const base = this.getBase();

    // Caso 1: Destino remoto aún vacío -> subida inicial directa.
    if (remoteManifest === null) {
      const snap = await this.buildSnapshot(opts);
      const outcome = await syncWithDestination(destination, snap.files, this.d.clock.now(), {
        cachedManifest: null,
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      if (outcome.status === "success") {
        this.setBase({ ...outcome.receipt.manifest, workspaces: snap.appMeta.workspaces });
      }
      return outcome;
    }

    // Caso 2: El destino remoto NO cambió desde nuestra última sincronización -> solo subimos cambios locales.
    if (base !== null && manifestsHaveSameFiles(base, remoteManifest)) {
      const snap = await this.buildSnapshot(opts);
      const outcome = await syncWithDestination(destination, snap.files, this.d.clock.now(), {
        cachedManifest: remoteManifest,
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      if (outcome.status === "success") {
        this.setBase({ ...outcome.receipt.manifest, workspaces: snap.appMeta.workspaces });
      } else if (outcome.status === "unchanged") {
        this.setBase({ ...remoteManifest, workspaces: snap.appMeta.workspaces });
      }
      return outcome;
    }

    // Caso 3: El destino remoto tiene cambios nuevos (o es la primera vinculación de esta PC con un Drive existente).
    const localSnap = await this.buildSnapshot(opts);
    const localHashes = await computeHashes(localSnap.files);

    // Si los archivos locales ya coinciden exactamente con el manifiesto remoto, solo registramos la base.
    if (sameHashesAsManifest(localHashes, remoteManifest)) {
      this.setBase({ ...remoteManifest, workspaces: localSnap.appMeta.workspaces });
      return { status: "unchanged", manifest: remoteManifest };
    }

    // Si el manifiesto remoto no es del formato unificado (sin app/workspaces.json), caemos a subida estándar.
    if (!remoteManifest.files["app/workspaces.json"]) {
      const outcome = await syncWithDestination(destination, localSnap.files, this.d.clock.now(), {
        cachedManifest: remoteManifest,
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      if (outcome.status === "success") {
        this.setBase({ ...outcome.receipt.manifest, workspaces: localSnap.appMeta.workspaces });
      } else if (outcome.status === "unchanged") {
        this.setBase({ ...remoteManifest, workspaces: localSnap.appMeta.workspaces });
      }
      return outcome;
    }

    // Elegimos únicamente las rutas canónicas que cambiaron en remoto y que no tenemos ya con el mismo SHA-256.
    const pathsToDownload: string[] = [];
    const needWorkspacesMeta =
      base === null ||
      !base.workspaces ||
      base.files["app/workspaces.json"]?.sha256 !== remoteManifest.files["app/workspaces.json"]?.sha256;

    for (const [path, entry] of Object.entries(remoteManifest.files)) {
      if (!isCanonicalSyncPath(path)) continue;
      if (path === "app/workspaces.json") {
        if (needWorkspacesMeta) pathsToDownload.push(path);
        continue;
      }
      const changedFromBase = base === null || base.files[path]?.sha256 !== entry.sha256;
      if (changedFromBase && localHashes.get(path) !== entry.sha256) {
        pathsToDownload.push(path);
      }
    }

    const dl = await downloadSelectedFiles(destination, pathsToDownload, {
      manifest: remoteManifest,
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (!dl.ok) return { status: "failed", error: dl.error };
    if (opts.signal?.aborted) return { status: "cancelled" };

    let remoteAppMeta: UnifiedAppMetadata;
    const rawRemoteMeta = dl.value.get("app/workspaces.json") ?? (
      localHashes.get("app/workspaces.json") === remoteManifest.files["app/workspaces.json"]?.sha256
        ? localSnap.files.get("app/workspaces.json")
        : undefined
    );
    if (rawRemoteMeta) {
      try {
        remoteAppMeta = JSON.parse(dec.decode(rawRemoteMeta)) as UnifiedAppMetadata;
      } catch {
        return { status: "failed", error: { kind: "INVALID", message: "app/workspaces.json remoto está dañado", retryable: false } };
      }
    } else if (base?.workspaces) {
      remoteAppMeta = { version: 4, workspaces: base.workspaces };
    } else {
      const metaDl = await downloadSelectedFiles(destination, ["app/workspaces.json"], {
        manifest: remoteManifest,
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      if (!metaDl.ok) return { status: "failed", error: metaDl.error };
      try {
        remoteAppMeta = JSON.parse(dec.decode(metaDl.value.get("app/workspaces.json")!)) as UnifiedAppMetadata;
      } catch {
        return { status: "failed", error: { kind: "INVALID", message: "app/workspaces.json remoto está dañado", retryable: false } };
      }
    }

    // Preferencias globales portables: si cambiaron en remoto, las aplicamos localmente.
    const rawPrefs = dl.value.get("app/preferences.json");
    if (rawPrefs && this.d.onRemotePreferences) {
      try {
        const parsed = JSON.parse(dec.decode(rawPrefs)) as Record<string, unknown>;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          if (parsed.version === 2 && isRecord(parsed.entries)) {
            const flat: Record<string, unknown> = {};
            for (const [k, entry] of Object.entries(parsed.entries)) {
              if (isRecord(entry) && "value" in entry) flat[k] = entry.value;
            }
            this.d.onRemotePreferences(filterPortablePreferences(flat));
          } else {
            this.d.onRemotePreferences(filterPortablePreferences(parsed));
          }
        }
      } catch { /* preferencias corruptas: se ignoran sin abortar */ }
    }

    const pulled: RemotePullSummary = {
      workspacesChanged: false,
      touchedWorkspaceIds: [],
      updatedPagesByWorkspace: {},
      conflictCopiesCreated: [],
    };

    await this.d.workspaces.withoutWriteNotification(async () => {
      const listRes = await this.d.workspaces.list();
      if (!listRes.ok) throw new Error(listRes.error.message);
      const localById = new Map(listRes.value.map((w) => [w.id, w]));
      const baseWsById = new Map((base?.workspaces ?? []).map((w) => [w.id, w]));
      const remoteWsIds = new Set(remoteAppMeta.workspaces.map((w) => w.id));
      const absorbedIds = new Set<string>();

      // 1. Espacios eliminados en otra PC (solo si existían en `base` y NO tienen ediciones locales pendientes).
      if (base?.workspaces) {
        for (const bw of base.workspaces) {
          const lw = localById.get(bw.id);
          if (!lw || remoteWsIds.has(bw.id)) continue;
          const prefix = `workspaces/${bw.id}/`;
          let modifiedLocally = lw.name !== bw.name || lw.color !== bw.color;
          if (!modifiedLocally) {
            for (const [p, sha] of localHashes) {
              if (p.startsWith(prefix) && base.files[p]?.sha256 !== sha) {
                modifiedLocally = true;
                break;
              }
            }
          }
          if (!modifiedLocally) {
            const del = await this.d.workspaces.delete(lw.id, { typedName: lw.name });
            if (del.ok) {
              this.invalidateWorkspace(lw.id);
              localById.delete(lw.id);
              pulled.workspacesChanged = true;
            }
          }
        }
      }

      // 2. Creación o reconciliación incremental de cada espacio remoto.
      for (const rw of remoteAppMeta.workspaces) {
        const prefix = `workspaces/${rw.id}/`;
        const lw = localById.get(rw.id);

        if (!lw) {
          // Si es primera vinculación y hay un espacio local vacío (0 páginas) con el mismo nombre, lo absorbemos.
          if (base === null) {
            for (const candidate of [...localById.values()]) {
              if (candidate.name === rw.name && !remoteWsIds.has(candidate.id)) {
                if (await isWorkspaceEmpty(this.d.workspaces, candidate.id)) {
                  const del = await this.d.workspaces.delete(candidate.id, { typedName: candidate.name });
                  if (del.ok) {
                    this.invalidateWorkspace(candidate.id);
                    localById.delete(candidate.id);
                    absorbedIds.add(candidate.id);
                  }
                  break;
                }
              }
            }
          }

          // Reunimos todos los archivos canónicos del espacio nuevo.
          const missingForNewWs: string[] = [];
          for (const path of Object.keys(remoteManifest.files)) {
            if (path.startsWith(prefix) && isCanonicalSyncPath(path) && !dl.value.has(path) && !localSnap.files.has(path)) {
              missingForNewWs.push(path);
            }
          }
          if (missingForNewWs.length > 0) {
            const extra = await downloadSelectedFiles(destination, missingForNewWs, {
              manifest: remoteManifest,
              ...(opts.signal ? { signal: opts.signal } : {}),
            });
            if (extra.ok) {
              for (const [k, v] of extra.value) dl.value.set(k, v);
            }
          }

          const wsFiles = new Map<string, Uint8Array>();
          for (const path of Object.keys(remoteManifest.files)) {
            if (!path.startsWith(prefix) || !isCanonicalSyncPath(path)) continue;
            const bytes = dl.value.get(path) ?? localSnap.files.get(path);
            if (bytes) wsFiles.set(path.slice(prefix.length), bytes);
          }

          const created = await restoreAsNewWorkspace(this.d.workspaces, this.d.assetsFor, wsFiles, {
            id: rw.id,
            name: rw.name,
            ...(rw.color ? { color: rw.color } : {}),
          });
          if (created.ok) {
            localById.set(created.value.workspace.id, created.value.workspace);
            this.invalidateWorkspace(rw.id);
            pulled.workspacesChanged = true;
            pulled.touchedWorkspaceIds.push(rw.id);
          }
          continue;
        }

        // El espacio ya existe localmente con el mismo `id`: reconciliamos metadatos (nombre y color).
        const bw = baseWsById.get(rw.id);
        if (rw.name !== lw.name) {
          const remoteRenamed = !bw || rw.name !== bw.name;
          const localRenamed = Boolean(bw && lw.name !== bw.name);
          if (remoteRenamed && (!localRenamed || remoteManifest.updatedAt >= (base?.updatedAt ?? 0))) {
            const ren = await this.d.workspaces.rename(rw.id, rw.name);
            if (ren.ok) {
              localById.set(rw.id, ren.value);
              this.invalidateWorkspace(rw.id);
              pulled.workspacesChanged = true;
            }
          }
        }
        if (rw.color !== lw.color) {
          const remoteRecolored = !bw || rw.color !== bw.color;
          const localRecolored = Boolean(bw && lw.color !== bw.color);
          if (remoteRecolored && (!localRecolored || remoteManifest.updatedAt >= (base?.updatedAt ?? 0))) {
            const col = await this.d.workspaces.setColor(rw.id, rw.color);
            if (col.ok) {
              localById.set(rw.id, col.value);
              pulled.workspacesChanged = true;
            }
          }
        }

        // Reconciliamos archivos internos del espacio (`data/<pageId>.json`, `databases/`, `tags.json`, `assets/`, etc.).
        const patchPut = new Map<string, Uint8Array>();
        const patchRemove: string[] = [];
        const conflictDisplaced: Uint8Array[] = [];

        for (const [fullPath, rEntry] of Object.entries(remoteManifest.files)) {
          if (!fullPath.startsWith(prefix) || !isCanonicalSyncPath(fullPath)) continue;
          const rel = fullPath.slice(prefix.length);
          if (rel === "workspace.json") continue;

          const rSha = rEntry.sha256;
          const lSha = localHashes.get(fullPath);
          const bSha = base?.files[fullPath]?.sha256;

          if (lSha === rSha) continue; // Idéntico en ambos
          if (base !== null && rSha === bSha) continue; // Solo cambió localmente: se subirá en el push

          const rBytes = dl.value.get(fullPath);
          if (!rBytes) continue;

          if (lSha === undefined || (base !== null && lSha === bSha)) {
            // Nuevo desde remoto o no tocado localmente desde la base -> avance limpio.
            patchPut.set(rel, rBytes);
          } else if (rel.startsWith("data/") && rel.endsWith(".json")) {
            // Conflicto real: la misma página fue editada sin red en ambas PCs.
            const lBytes = localSnap.files.get(fullPath)!;
            const lPage = parsePageFile(lBytes, rel);
            const rPage = parsePageFile(rBytes, rel);
            if (lPage.ok && rPage.ok) {
              if (rPage.value.updatedAt >= lPage.value.updatedAt) {
                patchPut.set(rel, rBytes);
                conflictDisplaced.push(lBytes);
              } else {
                // La versión local es más reciente: se queda como principal y guardamos la remota como copia de conflicto.
                conflictDisplaced.push(rBytes);
              }
            } else {
              patchPut.set(rel, rBytes);
            }
          } else {
            patchPut.set(rel, rBytes);
          }
        }

        if (base !== null) {
          for (const [fullPath, bEntry] of Object.entries(base.files)) {
            if (!fullPath.startsWith(prefix) || !isCanonicalSyncPath(fullPath)) continue;
            const rel = fullPath.slice(prefix.length);
            if (rel === "workspace.json") continue;
            if (remoteManifest.files[fullPath] !== undefined) continue;
            const lSha = localHashes.get(fullPath);
            if (lSha !== undefined && lSha === bEntry.sha256) {
              // Se eliminó en la otra PC y aquí no se había editado desde la base.
              patchRemove.push(rel);
            }
          }
        }

        if (patchPut.size > 0 || patchRemove.length > 0 || conflictDisplaced.length > 0) {
          const opened = await this.d.workspaces.open(rw.id);
          if (opened.ok) {
            const target = { store: opened.value.store, assets: this.d.assetsFor(opened.value.workspace.location) };
            const touchedPages = new Set<string>();
            if (patchPut.size > 0 || patchRemove.length > 0) {
              const applied = await applyWorkspacePatch(target, { put: patchPut, remove: patchRemove });
              if (applied.ok) {
                for (const pid of applied.value.updatedPageIds) touchedPages.add(pid);
                for (const pid of applied.value.removedPageIds) touchedPages.add(pid);
              }
            }
            for (const displaced of conflictDisplaced) {
              const copy = await saveConflictCopyPage(opened.value.store, displaced, this.d.clock.now());
              if (copy.ok) {
                touchedPages.add(copy.value.id);
                pulled.conflictCopiesCreated.push({ workspaceId: rw.id, pageId: copy.value.id, title: copy.value.title });
              }
            }
            this.invalidateWorkspace(rw.id);
            pulled.touchedWorkspaceIds.push(rw.id);
            if (touchedPages.size > 0) {
              pulled.updatedPagesByWorkspace[rw.id] = [...touchedPages];
            }
          }
        }
      }

      // 3. Predeterminado de captura rápida.
      const remoteDefault = remoteAppMeta.workspaces.find((w) => w.isCaptureDefault);
      const baseDefault = (base?.workspaces ?? []).find((w) => w.isCaptureDefault);
      const hadUnrelatedLocalDefault =
        base === null &&
        listRes.value.some((w) => w.isCaptureDefault && !remoteWsIds.has(w.id) && !absorbedIds.has(w.id));
      if (remoteDefault && localById.has(remoteDefault.id) && !hadUnrelatedLocalDefault) {
        if (base === null || baseDefault?.id !== remoteDefault.id) {
          const curDefault = [...localById.values()].find((w) => w.isCaptureDefault);
          if (curDefault?.id !== remoteDefault.id) {
            await this.d.workspaces.setCaptureDefault(remoteDefault.id).catch(() => null);
            pulled.workspacesChanged = true;
          }
        }
      }
    });

    // 4. Reconstruimos la instantánea fusionada y subimos solo lo que aún difiera del manifiesto remoto (0 subidas si fue puro pull).
    const mergedSnap = hasRemotePullChanges(pulled) || rawPrefs !== undefined
      ? await this.buildSnapshot(opts.maxAssetBytes === undefined ? {} : { maxAssetBytes: opts.maxAssetBytes })
      : localSnap;

    const pushOutcome = await syncWithDestination(destination, mergedSnap.files, this.d.clock.now(), {
      cachedManifest: remoteManifest,
      ...(opts.signal ? { signal: opts.signal } : {}),
    });

    const pullInfo = hasRemotePullChanges(pulled) ? { pulled } : {};
    if (pushOutcome.status === "success") {
      this.setBase({ ...pushOutcome.receipt.manifest, workspaces: mergedSnap.appMeta.workspaces });
      return { ...pushOutcome, ...pullInfo };
    }
    if (pushOutcome.status === "unchanged") {
      this.setBase({ ...remoteManifest, workspaces: mergedSnap.appMeta.workspaces });
      return { ...pushOutcome, ...pullInfo };
    }
    return pushOutcome;
  }
}
