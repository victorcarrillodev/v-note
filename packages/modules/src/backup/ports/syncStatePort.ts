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
  /** Marca local persistida para ejecutar una sola vez la limpieza de copias de conflicto heredadas (RF-110). */
  conflictCleanupDone?: boolean;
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

/**
 * Indica si una ruta del respaldo corresponde a un archivo fusionable de texto/JSON
 * cuyo contenido debe guardarse localmente como último punto común (excluye binarios
 * `assets/*` y derivados como `.md` o `trash.json`).
 */
export function isBaseSnapshotPath(path: string): boolean {
  if (
    path === "app/workspaces.json" ||
    path === "app/preferences.json" ||
    path === "app/personal-dictionary.txt"
  ) {
    return true;
  }
  if (!path.startsWith("workspaces/")) return false;
  const slash = path.indexOf("/", "workspaces/".length);
  if (slash === -1) return false;
  const rel = path.slice(slash + 1);
  return (
    rel === "workspace.json" ||
    rel === "page-defaults.json" ||
    rel === "diagram-defaults.json" ||
    rel === "dictionary.txt" ||
    rel === "stickies.json" ||
    rel === "tags.json" ||
    rel === "reminders.json" ||
    rel === "asset-notes.json" ||
    (rel.startsWith("data/") && rel.endsWith(".json")) ||
    (rel.startsWith("databases/") && rel.endsWith(".json"))
  );
}

/** Filtra y clona solo los archivos fusionables para persistirlos como contenido del último punto común. */
export function filterBaseSnapshotFiles(files: ReadonlyMap<string, Uint8Array>): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) {
    if (isBaseSnapshotPath(path)) out.set(path, new Uint8Array(bytes));
  }
  return out;
}

/** Puerto local (no sincronizado) para persistir el estado base de sincronización y la identidad del dispositivo. */
export interface SyncStateStore {
  load(): Promise<LocalSyncState | null>;
  save(state: LocalSyncState): Promise<void>;
  clearDestinationState(): Promise<void>;
  /** Lee los archivos del último punto común guardados localmente para `destinationId` (nunca se suben al destino). */
  loadBaseFiles(destinationId: string): Promise<Map<string, Uint8Array>>;
  /** Reemplaza los archivos del último punto común para `destinationId` (solo archivos fusionables, sin `assets/*`). */
  saveBaseFiles(destinationId: string, files: ReadonlyMap<string, Uint8Array>): Promise<void>;
}
