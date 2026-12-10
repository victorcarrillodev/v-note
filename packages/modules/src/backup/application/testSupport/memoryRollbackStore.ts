import type { RollbackMeta, RollbackStore } from "../../ports/rollbackPort";

function cloneFiles(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  const copy = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) {
    copy.set(path, new Uint8Array(bytes));
  }
  return copy;
}

/** Implementación en memoria de `RollbackStore` para pruebas unitarias y de contrato. */
export class MemoryRollbackStore implements RollbackStore {
  private entries = new Map<string, { meta: RollbackMeta; files: Map<string, Uint8Array> }>();

  async save(meta: RollbackMeta, files: Map<string, Uint8Array>): Promise<void> {
    this.entries.set(meta.id, {
      meta: { ...meta },
      files: cloneFiles(files),
    });
  }

  private sortedMetasDesc(): RollbackMeta[] {
    return [...this.entries.values()]
      .map((e) => e.meta)
      .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  }

  async latest(): Promise<RollbackMeta | null> {
    const newest = this.sortedMetasDesc()[0];
    return newest ? { ...newest } : null;
  }

  async load(id: string): Promise<Map<string, Uint8Array> | null> {
    const entry = this.entries.get(id);
    return entry ? cloneFiles(entry.files) : null;
  }

  async prune(keepLast: number): Promise<void> {
    const keep = Math.max(0, Math.floor(keepLast));
    const ordered = this.sortedMetasDesc();
    for (const old of ordered.slice(keep)) {
      this.entries.delete(old.id);
    }
  }
}
