import type { RemoteManifest, Tombstone } from "../domain/destination";

export type ConflictRecord = {
  id: string;
  workspaceId: string;
  originalPageId: string;
  conflictPageId: string;
  title: string;
  sourceDeviceName: string;
  conflictAt: number;
};

export type LocalSyncState = {
  deviceId: string;
  deviceName: string;
  destinationFingerprint: string | null;
  baseManifest: RemoteManifest | null;
  tombstones: Tombstone[];
  pendingConflicts: ConflictRecord[];
  lastSyncAt: number | null;
};

/** Estado tras olvidar el destino: solo se conserva la identidad del dispositivo (para `clearDestinationState`). */
export const withoutDestination = (s: LocalSyncState): LocalSyncState => ({
  deviceId: s.deviceId,
  deviceName: s.deviceName,
  destinationFingerprint: null,
  baseManifest: null,
  tombstones: [],
  pendingConflicts: [],
  lastSyncAt: null,
});

/** Puerto local (no sincronizado) para persistir el estado base de sincronización y la identidad del dispositivo. */
export interface SyncStateStore {
  load(): Promise<LocalSyncState | null>;
  save(state: LocalSyncState): Promise<void>;
  clearDestinationState(): Promise<void>;
}
