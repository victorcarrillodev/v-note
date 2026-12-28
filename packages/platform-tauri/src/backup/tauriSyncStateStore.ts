import {
  filterBaseSnapshotFiles,
  withoutDestination,
  type LocalSyncState,
  type SyncStateStore,
} from "@vnote/modules/backup";

/** Puerto mínimo de archivos para persistencia local atómica en Tauri. */
export interface TauriFsPort {
  readFile(path: string): Promise<Uint8Array | null>;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
  renameFile(from: string, to: string): Promise<void>;
  removeFile(path: string): Promise<void>;
}

type EncodedBaseEntry = string | { b64: string };
type BaseFilesDiskPayload = {
  version: 1;
  destinations: Record<string, Record<string, EncodedBaseEntry>>;
};

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function encodeBaseEntry(bytes: Uint8Array): EncodedBaseEntry {
  try {
    return dec.decode(bytes);
  } catch {
    return { b64: bytesToBase64(bytes) };
  }
}

function decodeBaseEntry(entry: unknown): Uint8Array | null {
  if (typeof entry === "string") return enc.encode(entry);
  if (entry && typeof entry === "object" && typeof (entry as { b64?: unknown }).b64 === "string") {
    return base64ToBytes((entry as { b64: string }).b64);
  }
  return null;
}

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

  private baseFilesPath(): string {
    return this.statePath.endsWith(".json")
      ? `${this.statePath.slice(0, -5)}.base.json`
      : `${this.statePath}.base.json`;
  }

  private async readBasePayload(): Promise<BaseFilesDiskPayload> {
    const raw = await this.fs.readFile(this.baseFilesPath());
    if (!raw) return { version: 1, destinations: {} };
    try {
      const parsed = JSON.parse(dec.decode(raw)) as unknown;
      if (
        parsed &&
        typeof parsed === "object" &&
        !Array.isArray(parsed) &&
        (parsed as Partial<BaseFilesDiskPayload>).version === 1 &&
        (parsed as Partial<BaseFilesDiskPayload>).destinations &&
        typeof (parsed as Partial<BaseFilesDiskPayload>).destinations === "object" &&
        !Array.isArray((parsed as Partial<BaseFilesDiskPayload>).destinations)
      ) {
        return parsed as BaseFilesDiskPayload;
      }
      return { version: 1, destinations: {} };
    } catch {
      return { version: 1, destinations: {} };
    }
  }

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
    await this.fs.removeFile(this.baseFilesPath()).catch(() => {});
    const current = await this.load();
    if (!current) return;
    await this.save(withoutDestination(current));
  }

  async loadBaseFiles(destinationId: string): Promise<Map<string, Uint8Array>> {
    const payload = await this.readBasePayload();
    const entries = payload.destinations[destinationId];
    const out = new Map<string, Uint8Array>();
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) return out;
    for (const [path, encoded] of Object.entries(entries)) {
      const bytes = decodeBaseEntry(encoded);
      if (bytes) out.set(path, bytes);
    }
    return out;
  }

  async saveBaseFiles(destinationId: string, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
    const filtered = filterBaseSnapshotFiles(files);
    const payload = await this.readBasePayload();
    const encodedEntries: Record<string, EncodedBaseEntry> = {};
    for (const [path, bytes] of filtered) {
      encodedEntries[path] = encodeBaseEntry(bytes);
    }
    payload.destinations[destinationId] = encodedEntries;
    await writeTauriFileAtomic(this.fs, this.baseFilesPath(), enc.encode(JSON.stringify(payload)));
  }
}
