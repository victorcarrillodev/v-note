import type { LocalSyncState, SyncStateStore } from "@vnote/modules/backup";

export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function cloneState(state: LocalSyncState): LocalSyncState {
  return JSON.parse(JSON.stringify(state)) as LocalSyncState;
}

function defaultStorage(): WebStorageLike | null {
  try {
    return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Almacén de estado local de sincronización para web sobre `localStorage`,
 * con degradación segura en memoria si el almacenamiento está bloqueado (p. ej. navegación privada).
 */
export class WebSyncStateStore implements SyncStateStore {
  private fallback: LocalSyncState | null = null;
  private readonly storage: WebStorageLike | null;

  constructor(
    storage?: WebStorageLike | null,
    private readonly key = "vnote:sync_state",
  ) {
    this.storage = storage === undefined ? defaultStorage() : storage;
  }

  async load(): Promise<LocalSyncState | null> {
    if (this.storage) {
      try {
        const raw = this.storage.getItem(this.key);
        if (raw === null) return this.fallback ? cloneState(this.fallback) : null;
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
        const state = parsed as LocalSyncState;
        this.fallback = cloneState(state);
        return cloneState(state);
      } catch {
        // Degradación segura si el navegador bloquea el acceso o el JSON está corrupto
      }
    }
    return this.fallback ? cloneState(this.fallback) : null;
  }

  async save(state: LocalSyncState): Promise<void> {
    const copy = cloneState(state);
    this.fallback = copy;
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify(copy));
    } catch {
      // Degradación segura en memoria ante cuota llena o modo privado
    }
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
