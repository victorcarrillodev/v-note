import { err, ok } from "@vnote/shared";
import type { BackupError, FetchLike } from "./githubClient";
import {
  MANIFEST_PATH,
  sha256Hex,
  type BackupDestination,
  type DestinationInfo,
  type DestResult,
  type FileChange,
  type RemoteManifest,
  type RemoteRevision,
  type SyncReceipt,
} from "../../domain/destination";

const enc = new TextEncoder();

function mapDriveError(status: number, body: string): BackupError {
  if (status === 403 && /storageQuotaExceeded|quotaExceeded/i.test(body)) {
    return { kind: "QUOTA_EXCEEDED", message: "La cuota de almacenamiento de Google Drive está llena", retryable: false };
  }
  if (status === 401 || status === 403) return { kind: "AUTH", message: "Sesión de Google Drive expirada o sin permisos", retryable: false };
  if (status === 429) return { kind: "RATE_LIMIT", message: "Límite de peticiones de Google Drive alcanzado", retryable: true };
  if (status >= 500) return { kind: "SERVER", message: `Error de Google Drive (${status})`, retryable: true };
  return { kind: "UNKNOWN", message: body || `Error HTTP ${status}`, retryable: false };
}

/**
 * Destino en Google Drive API v3:
 * Guarda `remoteId` por archivo en `backup-manifest.json` y actualiza in-place con `PATCH`
 * para no crear archivos duplicados con el mismo nombre.
 */
export class GoogleDriveDestination implements BackupDestination {
  readonly kind = "google-drive" as const;
  private manifestFileId: string | null = null;
  private prevFiles: RemoteManifest["files"] = {};
  private prevBundleFiles: RemoteManifest["files"] = {};

  constructor(
    private d: {
      fetch: FetchLike;
      getAccessToken: (forceRefresh?: boolean) => Promise<string | null>;
      folderId: string;
      label?: string;
    },
  ) {}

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

  private resolvedFolder: string | null = null;

  /** Carpeta donde se guarda todo: si no se eligió una (raíz), se usa o crea «v-note-backup» para no dejar archivos sueltos en el Drive. */
  private async folder(): Promise<DestResult<string>> {
    const id = this.d.folderId.trim();
    if (id && id !== "root") return ok(id);
    if (this.resolvedFolder) return ok(this.resolvedFolder);
    const token = await this.d.getAccessToken();
    if (!token) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
    const ensured = await ensureDriveBackupFolder(this.d.fetch, token);
    if (!ensured.ok) return ensured;
    this.resolvedFolder = ensured.value.id;
    return ok(ensured.value.id);
  }

  private async authHeaders(extra: Record<string, string> = {}): Promise<Record<string, string> | null> {
    const token = await this.d.getAccessToken();
    if (!token) return null;
    return { Authorization: `Bearer ${token}`, ...extra };
  }

  async checkConnection(signal?: AbortSignal): Promise<DestResult<DestinationInfo>> {
    const folder = await this.folder();
    if (!folder.ok) return folder;
    try {
      const r = await this.authFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folder.value)}?fields=id,name`, {
        ...(signal ? { signal } : {}),
      });
      if (!r) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
      if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
      const data = (await r.json()) as { name?: string };
      return ok({ kind: "google-drive", label: this.d.label ?? data.name ?? "Google Drive", writable: true });
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async readManifest(signal?: AbortSignal): Promise<DestResult<RemoteManifest | null>> {
    const folder = await this.folder();
    if (!folder.ok) return folder;
    try {
      const q = encodeURIComponent(`'${folder.value}' in parents and name='${MANIFEST_PATH}' and trashed=false`);
      const listRes = await this.authFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
        ...(signal ? { signal } : {}),
      });
      if (!listRes) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
      if (listRes.status < 200 || listRes.status >= 300) return err(mapDriveError(listRes.status, await listRes.text()));
      const listJson = (await listRes.json()) as { files?: { id: string }[] };
      const id = listJson.files?.[0]?.id;
      if (!id) {
        this.manifestFileId = null;
        this.prevFiles = {};
        this.prevBundleFiles = {};
        return ok(null);
      }
      this.manifestFileId = id;
      const dl = await this.authFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, {
        ...(signal ? { signal } : {}),
      });
      if (!dl) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
      if (dl.status < 200 || dl.status >= 300) return err(mapDriveError(dl.status, await dl.text()));
      const rawText = await dl.text();
      const manifest = JSON.parse(rawText) as RemoteManifest;
      const revision = manifest.revision ?? (await sha256Hex(enc.encode(rawText)));
      this.prevFiles = manifest.files ?? {};
      this.prevBundleFiles = manifest.bundleFiles ?? {};
      return ok({ ...manifest, revision });
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  private async upsertFile(name: string, bytes: Uint8Array, existingId: string | undefined, signal?: AbortSignal): Promise<DestResult<string>> {
    if (existingId) {
      const r = await this.authFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=media`, {
        method: "PATCH",
        headers: { "Content-Type": "application/octet-stream" },
        body: bytes,
        ...(signal ? { signal } : {}),
      });
      if (!r) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
      if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
      return ok(existingId);
    }

    const folder = await this.folder();
    if (!folder.ok) return folder;
    const boundary = "vnote_drive_boundary";
    const metaPart = JSON.stringify({ name, parents: [folder.value] });
    const head = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`);
    const tail = enc.encode(`\r\n--${boundary}--`);
    const payload = new Uint8Array(head.length + bytes.length + tail.length);
    payload.set(head, 0);
    payload.set(bytes, head.length);
    payload.set(tail, head.length + bytes.length);
    const r = await this.authFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: payload,
      ...(signal ? { signal } : {}),
    });
    if (!r) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
    if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
    const created = (await r.json()) as { id: string };
    return ok(created.id);
  }

  async applyChanges(
    ops: { put: FileChange[]; remove: string[]; nextManifest: RemoteManifest; expectedRevision?: string | null },
    opts?: { signal?: AbortSignal },
  ): Promise<DestResult<SyncReceipt>> {
    const headers = await this.authHeaders();
    if (!headers) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });

    if (ops.expectedRevision !== undefined) {
      const cur = await this.readManifest(opts?.signal);
      if (!cur.ok) return cur;
      const currentRev = cur.value?.revision ?? null;
      if (ops.expectedRevision !== currentRev) {
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió desde la última sincronización", retryable: true });
      }
    }

    const updatedManifest: RemoteManifest = {
      ...ops.nextManifest,
      files: { ...ops.nextManifest.files },
      ...(ops.nextManifest.bundleFiles ? { bundleFiles: { ...ops.nextManifest.bundleFiles } } : {}),
    };
    let uploaded = 0;
    let updated = 0;

    try {
      for (const f of ops.put) {
        if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        const existingId = f.remoteId ?? this.prevFiles[f.path]?.remoteId ?? this.prevBundleFiles[f.path]?.remoteId;
        const up = await this.upsertFile(f.path, f.bytes, existingId, opts?.signal);
        if (!up.ok) return up;
        if (updatedManifest.files[f.path]) {
          updatedManifest.files[f.path] = { ...updatedManifest.files[f.path]!, remoteId: up.value };
        } else if (updatedManifest.bundleFiles?.[f.path]) {
          updatedManifest.bundleFiles[f.path] = { ...updatedManifest.bundleFiles[f.path]!, remoteId: up.value };
        }
        if (existingId) updated++;
        else uploaded++;
      }

      for (const p of ops.remove) {
        if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        const rid = this.prevFiles[p]?.remoteId ?? this.prevBundleFiles[p]?.remoteId;
        if (!rid) continue;
        const del = await this.d.fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(rid)}`, {
          method: "DELETE",
          headers,
          ...(opts?.signal ? { signal: opts.signal } : {}),
        });
        if (del.status === 404 || del.status === 410) continue;
        if (del.status < 200 || del.status >= 300) return err(mapDriveError(del.status, await del.text()));
      }

      const manifestBytes = enc.encode(JSON.stringify(updatedManifest, null, 2));
      const savedRevision = updatedManifest.revision ?? (await sha256Hex(manifestBytes));
      const mUp = await this.upsertFile(MANIFEST_PATH, manifestBytes, this.manifestFileId ?? undefined, opts?.signal);
      if (!mUp.ok) return mUp;
      this.manifestFileId = mUp.value;
      this.prevFiles = updatedManifest.files;
      this.prevBundleFiles = updatedManifest.bundleFiles ?? {};

      return ok({ manifest: { ...updatedManifest, revision: savedRevision }, uploaded, updated, removed: ops.remove.length });
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  private async downloadByEntries(
    entries: [string, string][],
    signal?: AbortSignal,
    opts?: { purgedOnMissing?: boolean },
  ): Promise<DestResult<Map<string, Uint8Array>>> {
    const out = new Map<string, Uint8Array>();
    try {
      for (const [path, remoteId] of entries) {
        if (signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        const r = await this.authFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(remoteId)}?alt=media`, {
          ...(signal ? { signal } : {}),
        });
        if (!r) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
        if (opts?.purgedOnMissing && (r.status === 404 || r.status === 410)) {
          return err({
            kind: "INVALID",
            message: "La revisión solicitada ya no está disponible en Google Drive",
            status: r.status,
            retryable: false,
          });
        }
        if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
        out.set(path, r.arrayBuffer ? new Uint8Array(await r.arrayBuffer()) : enc.encode(await r.text()));
      }
      return ok(out);
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  private async ensureManifestFileId(signal?: AbortSignal): Promise<DestResult<string | null>> {
    if (this.manifestFileId) return ok(this.manifestFileId);
    const headers = await this.authHeaders();
    if (!headers) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });
    const folder = await this.folder();
    if (!folder.ok) return folder;
    try {
      const q = encodeURIComponent(`'${folder.value}' in parents and name='${MANIFEST_PATH}' and trashed=false`);
      const listRes = await this.d.fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
        headers,
        ...(signal ? { signal } : {}),
      });
      if (listRes.status < 200 || listRes.status >= 300) return err(mapDriveError(listRes.status, await listRes.text()));
      const listJson = (await listRes.json()) as { files?: { id: string }[] };
      const id = listJson.files?.[0]?.id ?? null;
      this.manifestFileId = id;
      return ok(id);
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

    const entries: [string, string][] = [];
    const source = manifest.bundleFiles && Object.keys(manifest.bundleFiles).length > 0 ? manifest.bundleFiles : manifest.files;
    for (const [path, entry] of Object.entries(source)) {
      if (entry.remoteId) entries.push([path, entry.remoteId]);
    }
    return this.downloadByEntries(entries, opts?.signal);
  }

  async downloadFiles(paths: readonly string[], opts?: { manifest?: RemoteManifest; signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
    if (paths.length === 0) return ok(new Map());
    let manifest = opts?.manifest ?? null;
    if (!manifest) {
      const mRes = await this.readManifest(opts?.signal);
      if (!mRes.ok) return mRes;
      manifest = mRes.value;
      if (!manifest) return ok(new Map());
    }

    const entries: [string, string][] = [];
    for (const path of paths) {
      const rid = manifest.files[path]?.remoteId ?? manifest.bundleFiles?.[path]?.remoteId;
      if (rid) entries.push([path, rid]);
    }
    return this.downloadByEntries(entries, opts?.signal);
  }

  async listRevisions(opts?: { limit?: number; signal?: AbortSignal }): Promise<DestResult<RemoteRevision[]>> {
    if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
    const mid = await this.ensureManifestFileId(opts?.signal);
    if (!mid.ok) return mid;
    if (!mid.value) return ok([]);

    const headers = await this.authHeaders();
    if (!headers) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });

    try {
      const pageSize = opts?.limit ?? 30;
      const r = await this.d.fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(mid.value)}/revisions?fields=revisions(id,modifiedTime,size)&pageSize=${pageSize}`,
        { headers, ...(opts?.signal ? { signal: opts.signal } : {}) },
      );
      if (r.status === 404 || r.status === 410) return ok([]);
      if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
      const json = (await r.json()) as { revisions?: { id: string; modifiedTime?: string }[] };
      const list: RemoteRevision[] = (json.revisions ?? [])
        .filter((rev) => typeof rev.id === "string" && rev.id.length > 0)
        .map((rev) => ({
          id: rev.id,
          createdAt: rev.modifiedTime ? Date.parse(rev.modifiedTime) || 0 : 0,
          label: rev.modifiedTime ?? rev.id,
        }))
        .reverse();
      return ok(list);
    } catch (e) {
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async downloadRevision(revisionId: string, opts?: { signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
    const mid = await this.ensureManifestFileId(opts?.signal);
    if (!mid.ok) return mid;
    if (!mid.value) {
      return err({ kind: "INVALID", message: "La revisión solicitada ya no está disponible en Google Drive", retryable: false });
    }

    const headers = await this.authHeaders();
    if (!headers) return err({ kind: "AUTH", message: "Falta autorización de Google Drive", retryable: false });

    let manifest: RemoteManifest;
    try {
      const r = await this.d.fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(mid.value)}/revisions/${encodeURIComponent(revisionId)}?alt=media`,
        { headers, ...(opts?.signal ? { signal: opts.signal } : {}) },
      );
      if (r.status === 404 || r.status === 410) {
        return err({
          kind: "INVALID",
          message: "La revisión solicitada ya no está disponible en Google Drive",
          status: r.status,
          retryable: false,
        });
      }
      if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
      manifest = (await r.json()) as RemoteManifest;
    } catch (e) {
      if (e instanceof SyntaxError) {
        return err({ kind: "INVALID", message: "El manifiesto de la revisión está dañado", retryable: false });
      }
      return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
    }

    const entries: [string, string][] = [];
    const source = manifest.bundleFiles && Object.keys(manifest.bundleFiles).length > 0 ? manifest.bundleFiles : (manifest.files ?? {});
    for (const [path, entry] of Object.entries(source)) {
      if (entry.remoteId) entries.push([path, entry.remoteId]);
    }
    return this.downloadByEntries(entries, opts?.signal, { purgedOnMissing: true });
  }
}

export type DriveFolder = { id: string; name: string };

/** Lista carpetas disponibles en Google Drive (no enviadas a la papelera) para elegir sin copiar IDs. */
export async function listDriveFolders(fetch: FetchLike, accessToken: string): Promise<DestResult<DriveFolder[]>> {
  try {
    const q = encodeURIComponent("mimeType='application/vnd.google-apps.folder' and trashed=false");
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&orderBy=name&pageSize=50`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (r.status < 200 || r.status >= 300) return err(mapDriveError(r.status, await r.text()));
    const json = (await r.json()) as { files?: { id: string; name: string }[] };
    return ok((json.files ?? []).filter((f) => f.id && f.name).map((f) => ({ id: f.id, name: f.name })));
  } catch (e) {
    return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
  }
}

/** Busca o crea una carpeta dedicada en la raíz de Google Drive para guardar los respaldos sin ensuciar la raíz. */
export async function ensureDriveBackupFolder(
  fetch: FetchLike,
  accessToken: string,
  name = "v-note-backup",
): Promise<DestResult<DriveFolder>> {
  try {
    const safeName = name.replace(/'/g, "\\'");
    const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${safeName}' and trashed=false`);
    const headers = { Authorization: `Bearer ${accessToken}` };
    const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`, { headers });
    if (listRes.status < 200 || listRes.status >= 300) return err(mapDriveError(listRes.status, await listRes.text()));
    const existing = ((await listRes.json()) as { files?: { id: string; name: string }[] }).files?.[0];
    if (existing?.id) return ok({ id: existing.id, name: existing.name || name });

    const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }),
    });
    if (createRes.status < 200 || createRes.status >= 300) return err(mapDriveError(createRes.status, await createRes.text()));
    const created = (await createRes.json()) as { id: string; name: string };
    return ok({ id: created.id, name: created.name || name });
  } catch (e) {
    return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
  }
}
