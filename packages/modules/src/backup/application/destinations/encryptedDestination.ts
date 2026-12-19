import { err, ok } from "@vnote/shared";
import { decrypt, encrypt, isEncrypted } from "../../domain/crypto";
import type { BackupDestination, DestinationInfo, DestResult, FileChange, RemoteManifest, RemoteRevision, SyncReceipt } from "../../domain/destination";

type Files = DestResult<Map<string, Uint8Array>>;

/** Descifra cada archivo con cabecera; los que no la tienen (respaldos anteriores, manifiesto) pasan tal cual. Todo o nada. */
async function decryptAll(res: Files, password: string | null): Promise<Files> {
  if (!res.ok) return res;
  const out = new Map<string, Uint8Array>();
  try {
    for (const [p, b] of res.value) {
      if (!isEncrypted(b)) out.set(p, b);
      else if (password) out.set(p, await decrypt(b, password));
      else throw new Error("Falta la contraseña del respaldo cifrado");
    }
  } catch (e) {
    return err({ kind: "AUTH", message: e instanceof Error ? e.message : String(e), retryable: false });
  }
  return ok(out);
}

/**
 * Decorador bajo `PackedDestination` (RF-16): cifra cada archivo físico al subirlo y lo descifra al bajarlo.
 * El manifiesto queda en claro con las huellas del contenido en claro, así el respaldo sigue siendo incremental:
 * un paquete solo se vuelve a cifrar (con sal e IV nuevos) cuando su contenido en claro cambió.
 * Con `encryptWrites` en falso solo descifra al leer: así se puede desactivar el cifrado y reescribir en claro.
 */
export class EncryptedDestination implements BackupDestination {
  readonly kind;
  readonly downloadFiles?: (paths: readonly string[], opts?: { manifest?: RemoteManifest; signal?: AbortSignal }) => Promise<Files>;
  readonly listRevisions?: (opts?: { limit?: number; signal?: AbortSignal }) => Promise<DestResult<RemoteRevision[]>>;
  readonly downloadRevision?: (revisionId: string, opts?: { signal?: AbortSignal }) => Promise<Files>;

  /** Último manifiesto conocido del destino: dice si los paquetes que ya están ahí van cifrados. */
  private prev: RemoteManifest | null | undefined;

  constructor(
    private readonly inner: BackupDestination,
    private readonly password: string | null,
    private readonly encryptWrites = true,
  ) {
    this.kind = inner.kind;
    if (inner.downloadFiles) this.downloadFiles = async (paths, opts) => decryptAll(await inner.downloadFiles!(paths, opts), password);
    if (inner.listRevisions) this.listRevisions = (opts) => inner.listRevisions!(opts);
    if (inner.downloadRevision) this.downloadRevision = async (id, opts) => decryptAll(await inner.downloadRevision!(id, opts), password);
  }

  checkConnection(signal?: AbortSignal): Promise<DestResult<DestinationInfo>> {
    return this.inner.checkConnection(signal);
  }

  async readManifest(signal?: AbortSignal): Promise<DestResult<RemoteManifest | null>> {
    const res = await this.inner.readManifest(signal);
    if (res.ok) this.prev = res.value;
    return res;
  }

  async applyChanges(
    ops: { put: FileChange[]; remove: string[]; nextManifest: RemoteManifest; expectedRevision?: string | null },
    opts?: { signal?: AbortSignal },
  ): Promise<DestResult<SyncReceipt>> {
    if (this.encryptWrites && !this.password) return err({ kind: "AUTH", message: "Falta la contraseña del respaldo cifrado", retryable: false });
    if (this.prev === undefined) {
      const m = await this.readManifest(opts?.signal);
      if (!m.ok) return m;
    }
    const plain = [...ops.put];
    // Al activar o desactivar el cifrado, los paquetes sin cambios también se reescriben: ninguno queda en el estado anterior.
    const prev = this.prev;
    if (prev && (prev.encrypted === true) !== this.encryptWrites) {
      const stale = Object.keys(ops.nextManifest.bundleFiles ?? {}).filter((p) => !plain.some((f) => f.path === p));
      if (stale.length > 0) {
        const signal = opts?.signal ? { signal: opts.signal } : {};
        const raw = this.inner.downloadFiles ? await this.inner.downloadFiles(stale, { manifest: prev, ...signal }) : await this.inner.downloadAll(signal);
        const got = await decryptAll(raw, this.password);
        if (!got.ok) return got;
        for (const p of stale) {
          const bytes = got.value.get(p);
          const entry = ops.nextManifest.bundleFiles![p]!;
          if (!bytes) return err({ kind: "INVALID", message: `No se encontró ${p} en el destino`, retryable: false });
          plain.push({ path: p, bytes, sha256: entry.sha256, size: bytes.byteLength, ...(entry.remoteId ? { remoteId: entry.remoteId } : {}) });
        }
      }
    }
    const put: FileChange[] = [];
    for (const f of plain) {
      if (!this.encryptWrites) { put.push(f); continue; }
      const bytes = await encrypt(f.bytes, this.password!);
      put.push({ ...f, bytes, size: bytes.byteLength });
    }
    const res = await this.inner.applyChanges({ ...ops, put, nextManifest: { ...ops.nextManifest, encrypted: this.encryptWrites } }, opts);
    if (res.ok) this.prev = res.value.manifest;
    return res;
  }

  async downloadAll(opts?: { signal?: AbortSignal }): Promise<Files> {
    return decryptAll(await this.inner.downloadAll(opts), this.password);
  }
}
