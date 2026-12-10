import {
  decodeSnapshotPackage,
  encodeSnapshotPackage,
  type RollbackMeta,
  type RollbackStore,
} from "@vnote/modules/backup";
import { writeTauriFileAtomic, type TauriFsPort } from "./tauriSyncStateStore";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/;
const ROLLBACK_FORMAT_VERSION = 2;

function isSafeId(id: string): boolean {
  return SAFE_ID_RE.test(id) && id !== "." && id !== ".." && !id.includes("..");
}

function sortMetasDesc(metas: readonly RollbackMeta[]): RollbackMeta[] {
  return [...metas].sort(
    (a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
  );
}

/** Almacén de puntos de seguridad locales (rollback) sobre Tauri fs con escritura atómica. */
export class TauriRollbackStore implements RollbackStore {
  private readonly dir: string;

  constructor(
    private fs: TauriFsPort,
    dir = "rollbacks",
  ) {
    this.dir = dir.replace(/[\\/]+$/, "");
  }

  private indexPath(): string {
    return `${this.dir}/index.json`;
  }

  private snapshotPath(id: string): string {
    return `${this.dir}/${id}.json`;
  }

  private async readIndex(): Promise<RollbackMeta[]> {
    const raw = await this.fs.readFile(this.indexPath());
    if (!raw) return [];
    try {
      const parsed = JSON.parse(dec.decode(raw)) as unknown;
      return Array.isArray(parsed) ? (parsed as RollbackMeta[]) : [];
    } catch {
      return [];
    }
  }

  private async writeIndex(metas: RollbackMeta[]): Promise<void> {
    await writeTauriFileAtomic(this.fs, this.indexPath(), enc.encode(JSON.stringify(metas, null, 2)));
  }

  async save(meta: RollbackMeta, files: Map<string, Uint8Array>): Promise<void> {
    if (!isSafeId(meta.id)) {
      throw new Error(`Identificador de rollback inválido: ${meta.id}`);
    }
    const pkgBytes = await encodeSnapshotPackage(files, {
      formatVersion: ROLLBACK_FORMAT_VERSION,
      createdAt: meta.createdAt,
    });
    await writeTauriFileAtomic(this.fs, this.snapshotPath(meta.id), pkgBytes);

    const existing = await this.readIndex();
    const next = sortMetasDesc([...existing.filter((m) => m.id !== meta.id), { ...meta }]);
    await this.writeIndex(next);
  }

  async latest(): Promise<RollbackMeta | null> {
    const sorted = sortMetasDesc(await this.readIndex());
    const newest = sorted[0];
    return newest ? { ...newest } : null;
  }

  async load(id: string): Promise<Map<string, Uint8Array> | null> {
    if (!isSafeId(id)) return null;
    const raw = await this.fs.readFile(this.snapshotPath(id));
    if (!raw) return null;
    const decoded = await decodeSnapshotPackage(raw);
    return decoded.ok ? decoded.value.files : null;
  }

  async prune(keepLast: number): Promise<void> {
    const keep = Math.max(0, Math.floor(keepLast));
    const sorted = sortMetasDesc(await this.readIndex());
    const kept = sorted.slice(0, keep);
    const removed = sorted.slice(keep);

    await this.writeIndex(kept);
    for (const old of removed) {
      if (isSafeId(old.id)) {
        await this.fs.removeFile(this.snapshotPath(old.id));
      }
    }
  }
}
