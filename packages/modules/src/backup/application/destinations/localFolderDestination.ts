import { err, ok } from "@vnote/shared";
import {
  MANIFEST_PATH,
  sha256Hex,
  type BackupDestination,
  type DestinationInfo,
  type DestResult,
  type FileChange,
  type RemoteManifest,
  type SyncReceipt,
} from "../../domain/destination";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Puerto de almacenamiento en carpeta local o sincronizada (Tauri fs / File System Access API). */
export interface FolderSyncPort {
  readonly label: string;
  readFile(relPath: string): Promise<Uint8Array | null>;
  writeFile(relPath: string, bytes: Uint8Array): Promise<void>;
  removeFile(relPath: string): Promise<void>;
  listFiles(): Promise<string[]>;
}

/** Destino de respaldo en carpeta local o sincronizada (Drive/Dropbox/OneDrive de escritorio). */
export class LocalFolderDestination implements BackupDestination {
  readonly kind = "local-folder" as const;

  constructor(private port: FolderSyncPort) {}

  async checkConnection(): Promise<DestResult<DestinationInfo>> {
    try {
      await this.port.listFiles();
      return ok({ kind: "local-folder", label: this.port.label, writable: true });
    } catch (e) {
      return err({ kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: false });
    }
  }

  async readManifest(): Promise<DestResult<RemoteManifest | null>> {
    try {
      const raw = await this.port.readFile(MANIFEST_PATH);
      if (!raw) return ok(null);
      const parsed = JSON.parse(dec.decode(raw)) as RemoteManifest;
      const revision = parsed.revision ?? (await sha256Hex(raw));
      return ok({ ...parsed, revision });
    } catch (e) {
      return err({ kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: false });
    }
  }

  async applyChanges(
    ops: { put: FileChange[]; remove: string[]; nextManifest: RemoteManifest; expectedRevision?: string | null },
    opts?: { signal?: AbortSignal },
  ): Promise<DestResult<SyncReceipt>> {
    try {
      let uploaded = 0;
      let updated = 0;
      const prev = await this.port.readFile(MANIFEST_PATH);
      const prevManifest = prev ? (JSON.parse(dec.decode(prev)) as RemoteManifest) : null;
      if (ops.expectedRevision !== undefined) {
        const currentRev = prev && prevManifest ? (prevManifest.revision ?? (await sha256Hex(prev))) : null;
        if (ops.expectedRevision !== currentRev) {
          return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió desde la última sincronización", retryable: true });
        }
      }
      const prevFiles = prevManifest ? prevManifest.files : {};

      for (const f of ops.put) {
        if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        await this.port.writeFile(f.path, f.bytes);
        if (prevFiles[f.path]) updated++;
        else uploaded++;
      }
      for (const p of ops.remove) {
        if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        await this.port.removeFile(p);
      }
      const manifestBytes = enc.encode(JSON.stringify(ops.nextManifest, null, 2));
      await this.port.writeFile(MANIFEST_PATH, manifestBytes);
      const savedRevision = ops.nextManifest.revision ?? (await sha256Hex(manifestBytes));
      return ok({ manifest: { ...ops.nextManifest, revision: savedRevision }, uploaded, updated, removed: ops.remove.length });
    } catch (e) {
      return err({ kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  private async readPaths(paths: string[], signal?: AbortSignal): Promise<DestResult<Map<string, Uint8Array>>> {
    try {
      const out = new Map<string, Uint8Array>();
      for (const p of paths) {
        if (signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
        if (p === MANIFEST_PATH) continue;
        const bytes = await this.port.readFile(p);
        if (bytes) out.set(p, bytes);
      }
      return ok(out);
    } catch (e) {
      return err({ kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async downloadAll(opts?: { signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    try {
      if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
      const paths = await this.port.listFiles();
      return this.readPaths(paths, opts?.signal);
    } catch (e) {
      return err({ kind: "UNKNOWN", message: e instanceof Error ? e.message : String(e), retryable: true });
    }
  }

  async downloadFiles(paths: readonly string[], opts?: { manifest?: RemoteManifest; signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>> {
    if (opts?.signal?.aborted) return err({ kind: "UNKNOWN", message: "Cancelado", retryable: false });
    if (paths.length === 0) return ok(new Map());
    return this.readPaths([...paths], opts?.signal);
  }
}
