import type { LocalSyncState, SyncStateStore } from "../../ports/syncStatePort";

function cloneState(state: LocalSyncState): LocalSyncState {
  return JSON.parse(JSON.stringify(state)) as LocalSyncState;
}

/** Implementación en memoria de `SyncStateStore` para pruebas unitarias y de contrato. */
export class MemorySyncStateStore implements SyncStateStore {
  private state: LocalSyncState | null = null;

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
    if (!this.state) return;
    this.state = {
      deviceId: this.state.deviceId,
      deviceName: this.state.deviceName,
      destinationFingerprint: null,
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [],
      lastSyncAt: null,
    };
  }
}
