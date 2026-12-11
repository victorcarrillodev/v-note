import { brand, err, ok } from "@vnote/shared";
import { unzipSync, zipSync } from "fflate";
import {
  downloadSelectedFiles,
  sha256Hex,
  type BackupDestination,
  type DestinationInfo,
  type DestResult,
  type FileChange,
  type ManifestEntry,
  type RemoteManifest,
  type RemoteRevision,
  type SyncReceipt,
} from "../../domain/destination";

/** Nombre del paquete de datos (notas, espacios, bases de datos y preferencias portables). */
export const DATA_BUNDLE_NAME = `data.${brand.name}`;
/** Nombre del paquete de adjuntos (imágenes, PDFs y binarios de los espacios). */
export const ASSETS_BUNDLE_NAME = `assets.${brand.name}`;

const ASSET_PATH_RE = /^workspaces\/[^/]+\/assets\//;
const FIXED_ZIP_MTIME = new Date(Date.UTC(2020, 0, 1, 0, 0, 0));

export function isAssetBackupPath(path: string): boolean {
  return ASSET_PATH_RE.test(path);
}

function packZipDeterministic(files: ReadonlyMap<string, Uint8Array>, level: 0 | 6): Uint8Array {
  const entries: Record<string, [Uint8Array, { level: 0 | 6; mtime: Date }]> = {};
  for (const path of [...files.keys()].sort()) {
    entries[path] = [files.get(path)!, { level, mtime: FIXED_ZIP_MTIME }];
  }
  return zipSync(entries);
}

function unpackZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const unpacked = unzipSync(bytes);
  const out = new Map<string, Uint8Array>();
  for (const [path, data] of Object.entries(unpacked)) {
    out.set(path, data);
  }
  return out;
}

function hasBundles(manifest: RemoteManifest | null | undefined): manifest is RemoteManifest & { bundleFiles: Record<string, ManifestEntry> } {
  return Boolean(manifest?.bundleFiles && Object.keys(manifest.bundleFiles).length > 0);
}

type CachedBundle = {
  sha256: string;
  files: Map<string, Uint8Array>;
};

/**
 * Decorador de `BackupDestination` que agrupa todos los archivos lógicos del respaldo en
 * como máximo 3 archivos físicos dentro de la carpeta destino:
 * - `data.<brand>` (notas, espacios, bases de datos y preferencias)
 * - `assets.<brand>` (adjuntos binarios; solo se crea/actualiza si hay adjuntos)
 * - `backup-manifest.json` (índice ligero con hashes por archivo lógico para 3-way merge)
 *
 * Mantiene retrocompatibilidad total al leer respaldos antiguos de archivos sueltos y los
 * migra automáticamente al formato empaquetado en la siguiente escritura.
 */
export class PackedDestination implements BackupDestination {
  readonly kind;
  private lastManifest: RemoteManifest | null | undefined = undefined;
  private cachedData: CachedBundle | null = null;
  private cachedAssets: CachedBundle | null = null;
  readonly listRevisions?: (opts?: { limit?: number; signal?: AbortSignal }) => Promise<DestResult<RemoteRevision[]>>;
  readonly downloadRevision?: (revisionId: string, opts?: { signal?: AbortSignal }) => Promise<DestResult<Map<string, Uint8Array>>>;

  constructor(private readonly inner: BackupDestination) {
    this.kind = inner.kind;
    if (inner.listRevisions) {
      this.listRevisions = (opts) => inner.listRevisions!(opts);
    }
    if (inner.downloadRevision) {
      this.downloadRevision = async (revisionId, opts) => {
        const res = await inner.downloadRevision!(revisionId, opts);
        if (!res.ok) return res;
        if (!res.value.has(DATA_BUNDLE_NAME) && !res.value.has(ASSETS_BUNDLE_NAME)) {
          return res;
        }
        const out = new Map<string, Uint8Array>();
        try {
          for (const bundleName of [DATA_BUNDLE_NAME, ASSETS_BUNDLE_NAME]) {
            const raw = res.value.get(bundleName);
            if (!raw) continue;
            for (const [p, b] of unpackZip(raw)) out.set(p, b);
          }
          return ok(out);
        } catch (e) {
          return err({
            kind: "INVALID",
            message: `La revisión solicitada está dañada: ${e instanceof Error ? e.message : String(e)}`,
            retryable: false,
          });
        }
      };
    }
  }

  checkConnection(signal?: AbortSignal): Promise<DestResult<DestinationInfo>> {
    return this.inner.checkConnection(signal);
  }

  async readManifest(signal?: AbortSignal): Promise<DestResult<RemoteManifest | null>> {
    const res = await this.inner.readManifest(signal);
    if (res.ok) this.lastManifest = res.value;
    return res;
  }

  private async loadBundleFiles(
    bundleName: string,
    manifest: RemoteManifest,
    signal?: AbortSignal,
  ): Promise<DestResult<Map<string, Uint8Array>>> {
    const entry = manifest.bundleFiles?.[bundleName];
    if (!entry) return ok(new Map());

    const cache = bundleName === DATA_BUNDLE_NAME ? this.cachedData : this.cachedAssets;
    if (cache && cache.sha256 === entry.sha256) {
      return ok(new Map(cache.files));
    }

    const dl = await downloadSelectedFiles(this.inner, [bundleName], {
      manifest,
      ...(signal ? { signal } : {}),
    });
    if (!dl.ok) return dl;
    const raw = dl.value.get(bundleName);
    if (!raw) return ok(new Map());

    try {
      const files = unpackZip(raw);
      const nextCache: CachedBundle = { sha256: entry.sha256, files: new Map(files) };
      if (bundleName === DATA_BUNDLE_NAME) this.cachedData = nextCache;
      else this.cachedAssets = nextCache;
      return ok(files);
    } catch (e) {
      return err({
        kind: "INVALID",
        message: `El paquete ${bundleName} está dañado: ${e instanceof Error ? e.message : String(e)}`,
        retryable: false,
      });
    }
  }

  async downloadAll(opts?: { signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    const mRes = await this.readManifest(opts?.signal);
    if (!mRes.ok) return mRes;
    const manifest = mRes.value;
    if (!manifest) return ok(new Map());

    if (!hasBundles(manifest)) {
      return this.inner.downloadAll(opts);
    }

    const out = new Map<string, Uint8Array>();
    for (const bundleName of [DATA_BUNDLE_NAME, ASSETS_BUNDLE_NAME]) {
      if (!manifest.bundleFiles[bundleName]) continue;
      const loaded = await this.loadBundleFiles(bundleName, manifest, opts?.signal);
      if (!loaded.ok) return loaded;
      for (const [p, b] of loaded.value) out.set(p, b);
    }
    return ok(out);
  }

  async downloadFiles(
    paths: readonly string[],
    opts?: { manifest?: RemoteManifest; signal?: AbortSignal },
  ): Promise<DestResult<Map<string, Uint8Array>>> {
    if (paths.length === 0) return ok(new Map());

    let manifest = opts?.manifest ?? this.lastManifest ?? null;
    if (!manifest) {
      const mRes = await this.readManifest(opts?.signal);
      if (!mRes.ok) return mRes;
      manifest = mRes.value;
      if (!manifest) return ok(new Map());
    }

    if (!hasBundles(manifest)) {
      return downloadSelectedFiles(this.inner, paths, {
        manifest,
        ...(opts?.signal ? { signal: opts.signal } : {}),
      });
    }

    const needData = paths.some((p) => !isAssetBackupPath(p));
    const needAssets = paths.some((p) => isAssetBackupPath(p));
    const merged = new Map<string, Uint8Array>();

    if (needData && manifest.bundleFiles[DATA_BUNDLE_NAME]) {
      const loaded = await this.loadBundleFiles(DATA_BUNDLE_NAME, manifest, opts?.signal);
      if (!loaded.ok) return loaded;
      for (const [p, b] of loaded.value) merged.set(p, b);
    }
    if (needAssets && manifest.bundleFiles[ASSETS_BUNDLE_NAME]) {
      const loaded = await this.loadBundleFiles(ASSETS_BUNDLE_NAME, manifest, opts?.signal);
      if (!loaded.ok) return loaded;
      for (const [p, b] of loaded.value) merged.set(p, b);
    }

    const out = new Map<string, Uint8Array>();
    for (const p of paths) {
      const b = merged.get(p);
      if (b) out.set(p, b);
    }
    return ok(out);
  }

  async applyChanges(
    ops: { put: FileChange[]; remove: string[]; nextManifest: RemoteManifest; expectedRevision?: string | null },
    opts?: { signal?: AbortSignal },
  ): Promise<DestResult<SyncReceipt>> {
    let prevManifest = this.lastManifest;
    if (prevManifest === undefined) {
      const mRes = await this.readManifest(opts?.signal);
      if (!mRes.ok) return mRes;
      prevManifest = mRes.value;
    }

    const migratingFromLegacy = Boolean(prevManifest && !hasBundles(prevManifest) && Object.keys(prevManifest.files).length > 0);
    const dataPut = ops.put.filter((f) => !isAssetBackupPath(f.path));
    const assetPut = ops.put.filter((f) => isAssetBackupPath(f.path));
    const dataRemove = ops.remove.filter((p) => !isAssetBackupPath(p));
    const assetRemove = ops.remove.filter((p) => isAssetBackupPath(p));

    const nextHasData = Object.keys(ops.nextManifest.files).some((p) => !isAssetBackupPath(p));
    const nextHasAssets = Object.keys(ops.nextManifest.files).some((p) => isAssetBackupPath(p));

    const dataDirty =
      migratingFromLegacy ||
      dataPut.length > 0 ||
      dataRemove.length > 0 ||
      (nextHasData && !prevManifest?.bundleFiles?.[DATA_BUNDLE_NAME]);
    const assetsDirty =
      migratingFromLegacy ||
      assetPut.length > 0 ||
      assetRemove.length > 0 ||
      (nextHasAssets && !prevManifest?.bundleFiles?.[ASSETS_BUNDLE_NAME]);

    let legacyAll: Map<string, Uint8Array> | null = null;
    if (migratingFromLegacy && prevManifest) {
      const dl = await this.inner.downloadAll(opts?.signal ? { signal: opts.signal } : undefined);
      if (!dl.ok) return dl;
      legacyAll = dl.value;
    }

    const physicalPut: FileChange[] = [];
    const physicalRemove: string[] = [];
    const nextBundleFiles: Record<string, ManifestEntry> = { ...(prevManifest?.bundleFiles ?? {}) };

    let nextDataMap: Map<string, Uint8Array> | null = null;
    let nextDataSha: string | null = null;
    if (dataDirty) {
      const baseMap = new Map<string, Uint8Array>();
      if (legacyAll) {
        for (const [p, b] of legacyAll) {
          if (!isAssetBackupPath(p)) baseMap.set(p, b);
        }
      } else if (prevManifest && hasBundles(prevManifest) && prevManifest.bundleFiles[DATA_BUNDLE_NAME]) {
        const loaded = await this.loadBundleFiles(DATA_BUNDLE_NAME, prevManifest, opts?.signal);
        if (!loaded.ok) return loaded;
        for (const [p, b] of loaded.value) baseMap.set(p, b);
      }

      for (const p of dataRemove) baseMap.delete(p);
      for (const f of dataPut) baseMap.set(f.path, f.bytes);
      for (const existingPath of [...baseMap.keys()]) {
        if (!ops.nextManifest.files[existingPath]) baseMap.delete(existingPath);
      }

      if (baseMap.size > 0) {
        const zipBytes = packZipDeterministic(baseMap, 6);
        const sha256 = await sha256Hex(zipBytes);
        const prevEntry = prevManifest?.bundleFiles?.[DATA_BUNDLE_NAME];
        nextBundleFiles[DATA_BUNDLE_NAME] = {
          sha256,
          size: zipBytes.byteLength,
          ...(prevEntry?.remoteId ? { remoteId: prevEntry.remoteId } : {}),
        };
        physicalPut.push({
          path: DATA_BUNDLE_NAME,
          bytes: zipBytes,
          sha256,
          size: zipBytes.byteLength,
          ...(prevEntry?.remoteId ? { remoteId: prevEntry.remoteId } : {}),
        });
        nextDataMap = baseMap;
        nextDataSha = sha256;
      } else {
        if (prevManifest?.bundleFiles?.[DATA_BUNDLE_NAME]) physicalRemove.push(DATA_BUNDLE_NAME);
        delete nextBundleFiles[DATA_BUNDLE_NAME];
      }
    }

    let nextAssetsMap: Map<string, Uint8Array> | null = null;
    let nextAssetsSha: string | null = null;
    if (assetsDirty) {
      const baseMap = new Map<string, Uint8Array>();
      if (legacyAll) {
        for (const [p, b] of legacyAll) {
          if (isAssetBackupPath(p)) baseMap.set(p, b);
        }
      } else if (prevManifest && hasBundles(prevManifest) && prevManifest.bundleFiles[ASSETS_BUNDLE_NAME]) {
        const loaded = await this.loadBundleFiles(ASSETS_BUNDLE_NAME, prevManifest, opts?.signal);
        if (!loaded.ok) return loaded;
        for (const [p, b] of loaded.value) baseMap.set(p, b);
      }

      for (const p of assetRemove) baseMap.delete(p);
      for (const f of assetPut) baseMap.set(f.path, f.bytes);
      for (const existingPath of [...baseMap.keys()]) {
        if (!ops.nextManifest.files[existingPath]) baseMap.delete(existingPath);
      }

      if (baseMap.size > 0) {
        const zipBytes = packZipDeterministic(baseMap, 0);
        const sha256 = await sha256Hex(zipBytes);
        const prevEntry = prevManifest?.bundleFiles?.[ASSETS_BUNDLE_NAME];
        nextBundleFiles[ASSETS_BUNDLE_NAME] = {
          sha256,
          size: zipBytes.byteLength,
          ...(prevEntry?.remoteId ? { remoteId: prevEntry.remoteId } : {}),
        };
        physicalPut.push({
          path: ASSETS_BUNDLE_NAME,
          bytes: zipBytes,
          sha256,
          size: zipBytes.byteLength,
          ...(prevEntry?.remoteId ? { remoteId: prevEntry.remoteId } : {}),
        });
        nextAssetsMap = baseMap;
        nextAssetsSha = sha256;
      } else {
        if (prevManifest?.bundleFiles?.[ASSETS_BUNDLE_NAME]) physicalRemove.push(ASSETS_BUNDLE_NAME);
        delete nextBundleFiles[ASSETS_BUNDLE_NAME];
      }
    }

    if (migratingFromLegacy && prevManifest) {
      for (const oldPath of Object.keys(prevManifest.files).sort()) {
        if (oldPath !== DATA_BUNDLE_NAME && oldPath !== ASSETS_BUNDLE_NAME) {
          physicalRemove.push(oldPath);
        }
      }
    }

    // Limpiar remoteId de las entradas lógicas (ahora los archivos físicos viven en bundleFiles).
    const cleanLogicalFiles: Record<string, ManifestEntry> = {};
    for (const [p, entry] of Object.entries(ops.nextManifest.files)) {
      cleanLogicalFiles[p] = { sha256: entry.sha256, size: entry.size };
    }

    const nextManifest: RemoteManifest = {
      ...ops.nextManifest,
      files: cleanLogicalFiles,
      bundleFiles: nextBundleFiles,
    };

    const applied = await this.inner.applyChanges(
      {
        put: physicalPut,
        remove: physicalRemove,
        nextManifest,
        ...(ops.expectedRevision !== undefined ? { expectedRevision: ops.expectedRevision } : {}),
      },
      opts,
    );
    if (!applied.ok) return applied;

    this.lastManifest = applied.value.manifest;
    if (nextDataMap && nextDataSha) {
      this.cachedData = { sha256: nextDataSha, files: nextDataMap };
    } else if (dataDirty && !nextBundleFiles[DATA_BUNDLE_NAME]) {
      this.cachedData = null;
    }
    if (nextAssetsMap && nextAssetsSha) {
      this.cachedAssets = { sha256: nextAssetsSha, files: nextAssetsMap };
    } else if (assetsDirty && !nextBundleFiles[ASSETS_BUNDLE_NAME]) {
      this.cachedAssets = null;
    }

    return applied;
  }
}
