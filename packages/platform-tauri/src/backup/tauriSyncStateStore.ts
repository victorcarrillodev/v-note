import type { LocalSyncState, SyncStateStore } from "@vnote/modules/backup";

/** Puerto mínimo de archivos para persistencia local atómica en Tauri. */
export interface TauriFsPort {
  readFile(path: string): Promise<Uint8Array | null>;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
  renameFile(from: string, to: string): Promise<void>;
  removeFile(path: string): Promise<void>;
}

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export async function writeTauriFileAtomic(fs: TauriFsPort, path: string, bytes: Uint8Array): Promise<void> {
  const tmpPath = `${path}.tmp`;
  await fs.writeFile(tmpPath, bytes);
  await fs.renameFile(tmpPath, path);
}

/** Almacén persistente de estado local de sincronización en disco (atómico por temp + rename). */
export class TauriSyncStateStore implements SyncStateStore {
  constructor(
    private fs: TauriFsPort,
    private statePath = "sync-state.json",
  ) {}

  async load(): Promise<LocalSyncState | null> {
    const raw = await this.fs.readFile(this.statePath);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(dec.decode(raw)) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      return parsed as LocalSyncState;
    } catch {
      return null;
    }
  }

  async save(state: LocalSyncState): Promise<void> {
    const bytes = enc.encode(JSON.stringify(state, null, 2));
    await writeTauriFileAtomic(this.fs, this.statePath, bytes);
  }

  async clearDestinationState(): Promise<void> {
    const current = await this.load();
    if (!current) return;
    await this.save({
      deviceId: current.deviceId,
      deviceName: current.deviceName,
      destinationFingerprint: null,
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [],
      lastSyncAt: null,
    });
  }
}
