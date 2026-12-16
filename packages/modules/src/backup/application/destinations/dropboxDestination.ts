import { err, ok } from "@vnote/shared";
import type { BackupError, FetchLike } from "./githubClient";
import {
  MANIFEST_PATH,
  type BackupDestination,
  type DestinationInfo,
  type DestResult,
  type FileChange,
  type RemoteManifest,
  type SyncReceipt,
} from "../../domain/destination";

const enc = new TextEncoder();
const dec = new TextDecoder();

function mapDropboxError(status: number, body: string): BackupError {
  if (/insufficient_space/i.test(body) || status === 507) {
    return { kind: "QUOTA_EXCEEDED", message: "No hay espacio suficiente en Dropbox", retryable: false };
  }
  if (status === 409 && /conflict/i.test(body)) {
    return { kind: "REF_CONFLICT", message: "El respaldo remoto cambió desde la última sincronización", status, retryable: true };
  }
  if (status === 401) return { kind: "AUTH", message: "Sesión de Dropbox expirada o inválida", retryable: false };
  if (status === 429) return { kind: "RATE_LIMIT", message: "Límite de peticiones de Dropbox alcanzado", retryable: true };
  if (status >= 500) return { kind: "SERVER", message: `Error de Dropbox (${status})`, retryable: true };
  return { kind: "UNKNOWN", message: body || `Error HTTP ${status}`, retryable: false };
}

function parseDropboxRev(headers: { get(n: string): string | null } | undefined): string | null {
  const raw = headers?.get("Dropbox-API-Result");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { rev?: unknown };
    return typeof parsed.rev === "string" && parsed.rev.length > 0 ? parsed.rev : null;
  } catch {
    return null;
  }
}

/**
 * Destino en Dropbox API v2:
 * Sube con `mode: "overwrite"` y `mute: true` para actualizar archivos sin duplicados ni ruido.
 */
export class DropboxDestination implements BackupDestination {
  readonly kind = "dropbox" as const;
  private readonly basePath: string;
  private manifestRev: string | null = null;

  constructor(
    private d: {
      fetch: FetchLike;
      getAccessToken: (forceRefresh?: boolean) => Promise<string | null>;
      basePath?: string;
      label?: string;
    },
  ) {
    this.basePath = (d.basePath ?? "/v-note-backup").replace(/\/+$/, "");
  }

  private async authFetch(
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array; signal?: AbortSignal } = {},
  ): Promise<Awaited<ReturnType<FetchLike>> | null> {
    const token = await this.d.getAccessToken();
    if (!token) return null;
    const res = await this.d.fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    if (res.status !== 401) return res;
    const fresh = await this.d.getAccessToken(true);
    if (!fresh) return res;
    return this.d.fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${fresh}` } });
  }

  private fullPath(rel: string): string {
    return `${this.basePath}/${rel.replace(/^\/+/, "")}`;
  }

  async checkConnection(signal?: AbortSignal): Promise<DestResult<DestinationInfo>> {
    try {
      const r = await this.authFetch("https://api.dropboxapi.com/2/users/get_current_account", {
        method: "POST",
        ...(signal ? { signal } : {}),
      });
      if (!r) return err({ kind: "AUTH", message: "Falta autorización de Dropbox", retryable: false });
      if (r.status < 200 || r.status >= 300) return err(mapDropboxError(r.status, await r.text()));
      return ok({ kind: "dropbox", label: this.d.label ?? "Dropbox", writable: true });
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async readManifest(signal?: AbortSignal): Promise<DestResult<RemoteManifest | null>> {
    try {
      const r = await this.authFetch("https://content.dropboxapi.com/2/files/download", {
        method: "POST",
        headers: {
          "Dropbox-API-Arg": JSON.stringify({ path: this.fullPath(MANIFEST_PATH) }),
        },
        ...(signal ? { signal } : {}),
      });
      if (!r) return err({ kind: "AUTH", message: "Falta autorización de Dropbox", retryable: false });
      if (r.status === 409) {
        this.manifestRev = null;
        return ok(null);
      }
      if (r.status < 200 || r.status >= 300) return err(mapDropboxError(r.status, await r.text()));
      const rev = parseDropboxRev(r.headers);
      this.manifestRev = rev;
      const manifest = (await r.json()) as RemoteManifest;
      const effectiveRevision = rev ?? manifest.revision;
      return ok(effectiveRevision ? { ...manifest, revision: effectiveRevision } : manifest);
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async applyChanges(
    ops: { put: FileChange[]; remove: string[]; nextManifest: RemoteManifest; expectedRevision?: string | null },
    opts?: { signal?: AbortSignal },
  ): Promise<DestResult<SyncReceipt>> {
    const token = await this.d.getAccessToken();
    if (!token) return err({ kind: "AUTH", message: "Falta autorización de Dropbox", retryable: false });

    const prevRes = await this.readManifest(opts?.signal);
    if (!prevRes.ok) return prevRes;
    if (ops.expectedRevision !== undefined) {
      const currentRev = prevRes.value ? (prevRes.value.revision ?? this.manifestRev ?? "__no_rev__") : null;
      if (ops.expectedRevision !== currentRev) {
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió desde la última sincronización", retryable: true });
      }
    }
    const prevFiles = prevRes.value ? prevRes.value.files : {};
    let uploaded = 0;
    let updated = 0;

    try {
      for (const f of ops.put) {
        if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        const r = await this.d.fetch("https://content.dropboxapi.com/2/files/upload", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/octet-stream",
            "Dropbox-API-Arg": JSON.stringify({ path: this.fullPath(f.path), mode: "overwrite", mute: true }),
          },
          body: dec.decode(f.bytes),
          ...(opts?.signal ? { signal: opts.signal } : {}),
        });
        if (r.status < 200 || r.status >= 300) return err(mapDropboxError(r.status, await r.text()));
        if (prevFiles[f.path]) updated++;
        else uploaded++;
      }

      for (const p of ops.remove) {
        if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        const r = await this.d.fetch("https://api.dropboxapi.com/2/files/delete_v2", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ path: this.fullPath(p) }),
          ...(opts?.signal ? { signal: opts.signal } : {}),
        });
        if (r.status !== 409 && (r.status < 200 || r.status >= 300)) return err(mapDropboxError(r.status, await r.text()));
      }

      const manifestMode =
        ops.expectedRevision === undefined
          ? "overwrite"
          : ops.expectedRevision === null
            ? "add"
            : { ".tag": "update", update: this.manifestRev ?? ops.expectedRevision };

      const mRes = await this.d.fetch("https://content.dropboxapi.com/2/files/upload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/octet-stream",
          "Dropbox-API-Arg": JSON.stringify({ path: this.fullPath(MANIFEST_PATH), mode: manifestMode, mute: true }),
        },
        body: JSON.stringify(ops.nextManifest, null, 2),
        ...(opts?.signal ? { signal: opts.signal } : {}),
      });
      if (mRes.status < 200 || mRes.status >= 300) {
        const body = await mRes.text();
        if (mRes.status === 409 && !/insufficient_space/i.test(body)) {
          return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió desde la última sincronización", status: 409, retryable: true });
        }
        return err(mapDropboxError(mRes.status, body));
      }
      const nextRev = parseDropboxRev(mRes.headers);
      if (nextRev) this.manifestRev = nextRev;
      const savedManifest = nextRev ? { ...ops.nextManifest, revision: nextRev } : ops.nextManifest;

      return ok({ manifest: savedManifest, uploaded, updated, removed: ops.remove.length });
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  private async downloadPaths(
    paths: string[],
    ignoreMissing: boolean,
    signal?: AbortSignal,
  ): Promise<DestResult<Map<string, Uint8Array>>> {
    const token = await this.d.getAccessToken();
    if (!token) return err({ kind: "AUTH", message: "Falta autorización de Dropbox", retryable: false });

    const out = new Map<string, Uint8Array>();
    try {
      for (const path of paths) {
        if (signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        const r = await this.d.fetch("https://content.dropboxapi.com/2/files/download", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Dropbox-API-Arg": JSON.stringify({ path: this.fullPath(path) }),
          },
          ...(signal ? { signal } : {}),
        });
        if (ignoreMissing && r.status === 409) continue;
        if (r.status < 200 || r.status >= 300) return err(mapDropboxError(r.status, await r.text()));
        out.set(path, r.arrayBuffer ? new Uint8Array(await r.arrayBuffer()) : enc.encode(await r.text()));
      }
      return ok(out);
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async downloadAll(opts?: { signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
    const mRes = await this.readManifest(opts?.signal);
    if (!mRes.ok) return mRes;
    const manifest = mRes.value;
    if (!manifest) return ok(new Map());
    const keys =
      manifest.bundleFiles && Object.keys(manifest.bundleFiles).length > 0
        ? Object.keys(manifest.bundleFiles)
        : Object.keys(manifest.files);
    return this.downloadPaths(keys, false, opts?.signal);
  }

  async downloadFiles(paths: readonly string[], opts?: { manifest?: RemoteManifest; signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
    if (paths.length === 0) return ok(new Map());
    return this.downloadPaths(paths.filter((p) => p !== MANIFEST_PATH), true, opts?.signal);
  }
}
