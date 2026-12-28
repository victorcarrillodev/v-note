import {
  filterBaseSnapshotFiles,
  withoutDestination,
  type LocalSyncState,
  type SyncStateStore,
} from "../../ports/syncStatePort";

function cloneState(state: LocalSyncState): LocalSyncState {
  return JSON.parse(JSON.stringify(state)) as LocalSyncState;
}

/** Implementación en memoria de `SyncStateStore` para pruebas unitarias y de contrato. */
export class MemorySyncStateStore implements SyncStateStore {
  private state: LocalSyncState | null = null;
  private baseFiles = new Map<string, Map<string, Uint8Array>>();

  constructor(initial: LocalSyncState | null = null) {
    this.state = initial ? cloneState(initial) : null;
  }

  async load(): Promise<LocalSyncState | null> {
    return this.state ? cloneState(this.state) : null;
  }

  async save(state: LocalSyncState): Promise<void> {
    this.state = cloneState(state);
  }

  async clearDestinationState(): Promise<void> {
    this.baseFiles.clear();
    if (!this.state) return;
    this.state = withoutDestination(this.state);
  }

  async loadBaseFiles(destinationId: string): Promise<Map<string, Uint8Array>> {
    const stored = this.baseFiles.get(destinationId);
    if (!stored) return new Map();
    const out = new Map<string, Uint8Array>();
    for (const [path, bytes] of stored) out.set(path, new Uint8Array(bytes));
    return out;
  }

  async saveBaseFiles(destinationId: string, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
    this.baseFiles.set(destinationId, filterBaseSnapshotFiles(files));
  }
}
