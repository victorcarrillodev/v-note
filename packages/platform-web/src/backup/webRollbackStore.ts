import {
  decodeSnapshotPackage,
  encodeSnapshotPackage,
  type RollbackMeta,
  type RollbackStore,
} from "@vnote/modules/backup";
import type { DirLike } from "../assets/opfsAssetStore";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/;
const INDEX_FILE = "rb-index.json";
const ROLLBACK_FORMAT_VERSION = 2;

function isSafeId(id: string): boolean {
  return SAFE_ID_RE.test(id) && id !== "." && id !== ".." && !id.includes("..");
}

function cloneFiles(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  const copy = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) copy.set(path, new Uint8Array(bytes));
  return copy;
}

function sortMetasDesc(metas: readonly RollbackMeta[]): RollbackMeta[] {
  return [...metas].sort(
    (a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
  );
}

export type DirProvider = DirLike | (() => Promise<DirLike | null>) | null;

/**
 * Almacén de puntos de seguridad locales (rollback) para entorno web sobre OPFS,
 * con degradación segura en memoria si OPFS no está disponible o falla.
 */
export class WebRollbackStore implements RollbackStore {
  private memory = new Map<string, { meta: RollbackMeta; files: Map<string, Uint8Array> }>();

  constructor(private readonly dirProvider: DirProvider = null) {}

  private async resolveDir(): Promise<DirLike | null> {
    if (!this.dirProvider) return null;
    if (typeof this.dirProvider === "function") {
      try {
        return await this.dirProvider();
      } catch {
        return null;
      }
    }
    return this.dirProvider;
  }

  private async readFile(dir: DirLike, name: string): Promise<Uint8Array | null> {
    try {
      const handle = await dir.getFileHandle(name);
      const file = await handle.getFile();
      return new Uint8Array(await file.arrayBuffer());
    } catch {
      return null;
    }
  }

  private async writeFile(dir: DirLike, name: string, bytes: Uint8Array): Promise<void> {
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(bytes);
    await writable.close();
  }

  private async readIndex(dir: DirLike): Promise<RollbackMeta[] | null> {
    const raw = await this.readFile(dir, INDEX_FILE);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(dec.decode(raw)) as unknown;
      return Array.isArray(parsed) ? (parsed as RollbackMeta[]) : null;
    } catch {
      return null;
    }
  }

  private snapshotFileName(id: string): string {
    return `rb-${id}.json`;
  }

  async save(meta: RollbackMeta, files: Map<string, Uint8Array>): Promise<void> {
    if (!isSafeId(meta.id)) {
      throw new Error(`Identificador de rollback inválido: ${meta.id}`);
    }
    const cloned = cloneFiles(files);
    this.memory.set(meta.id, { meta: { ...meta }, files: cloned });

    const dir = await this.resolveDir();
    if (!dir) return;
    try {
      const pkgBytes = await encodeSnapshotPackage(cloned, {
        formatVersion: ROLLBACK_FORMAT_VERSION,
        createdAt: meta.createdAt,
      });
      await this.writeFile(dir, this.snapshotFileName(meta.id), pkgBytes);
      const existing = (await this.readIndex(dir)) ?? [];
      const next = sortMetasDesc([...existing.filter((m) => m.id !== meta.id), { ...meta }]);
      await this.writeFile(dir, INDEX_FILE, enc.encode(JSON.stringify(next, null, 2)));
    } catch {
      // Degradación segura en memoria si OPFS falla
    }
  }

  async latest(): Promise<RollbackMeta | null> {
    const dir = await this.resolveDir();
    if (dir) {
      const index = await this.readIndex(dir);
      if (index && index.length > 0) {
        const newest = sortMetasDesc(index)[0];
        if (newest) return { ...newest };
      }
    }
    const memSorted = sortMetasDesc([...this.memory.values()].map((e) => e.meta));
    return memSorted[0] ? { ...memSorted[0] } : null;
  }

  async load(id: string): Promise<Map<string, Uint8Array> | null> {
    if (!isSafeId(id)) return null;
    const dir = await this.resolveDir();
    if (dir) {
      const raw = await this.readFile(dir, this.snapshotFileName(id));
      if (raw) {
        const decoded = await decodeSnapshotPackage(raw);
        if (decoded.ok) return decoded.value.files;
      }
    }
    const mem = this.memory.get(id);
    return mem ? cloneFiles(mem.files) : null;
  }

  async prune(keepLast: number): Promise<void> {
    const keep = Math.max(0, Math.floor(keepLast));
    const memSorted = sortMetasDesc([...this.memory.values()].map((e) => e.meta));
    for (const old of memSorted.slice(keep)) {
      this.memory.delete(old.id);
    }

    const dir = await this.resolveDir();
    if (!dir) return;
    try {
      const index = (await this.readIndex(dir)) ?? [];
      const sorted = sortMetasDesc(index);
      const kept = sorted.slice(0, keep);
      const removed = sorted.slice(keep);
      await this.writeFile(dir, INDEX_FILE, enc.encode(JSON.stringify(kept, null, 2)));
      for (const old of removed) {
        if (isSafeId(old.id)) {
          await dir.removeEntry(this.snapshotFileName(old.id)).catch(() => {});
        }
      }
    } catch {
      // Degradación segura
    }
  }
}
