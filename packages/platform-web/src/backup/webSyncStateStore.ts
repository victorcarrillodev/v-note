import {
  filterBaseSnapshotFiles,
  withoutDestination,
  type LocalSyncState,
  type SyncStateStore,
} from "@vnote/modules/backup";

export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type BaseFilesRecord = {
  key: string;
  entries: Array<[string, Uint8Array]>;
};

const BASE_DB_NAME = "vnote-sync-base";
const BASE_STORE_NAME = "base_files";
const BASE_DB_VERSION = 1;

function cloneState(state: LocalSyncState): LocalSyncState {
  return JSON.parse(JSON.stringify(state)) as LocalSyncState;
}

function cloneFileMap(files: ReadonlyMap<string, Uint8Array> | undefined): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  if (!files) return out;
  for (const [path, bytes] of files) out.set(path, new Uint8Array(bytes));
  return out;
}

function toBytes(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) return new Uint8Array(raw);
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw.slice(0));
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  }
  return null;
}

function defaultStorage(): WebStorageLike | null {
  try {
    return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function defaultIndexedDb(): IDBFactory | null {
  try {
    return typeof globalThis.indexedDB !== "undefined" ? globalThis.indexedDB : null;
  } catch {
    return null;
  }
}

function openBaseDb(idb: IDBFactory, dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(dbName, BASE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BASE_STORE_NAME)) {
        db.createObjectStore(BASE_STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

async function idbGetRecord(idb: IDBFactory, dbName: string, key: string): Promise<BaseFilesRecord | null> {
  const db = await openBaseDb(idb, dbName);
  try {
    return await new Promise<BaseFilesRecord | null>((resolve, reject) => {
      const tx = db.transaction(BASE_STORE_NAME, "readonly");
      const req = tx.objectStore(BASE_STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = req.result as unknown;
        if (val && typeof val === "object" && Array.isArray((val as BaseFilesRecord).entries)) {
          resolve(val as BaseFilesRecord);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error ?? new Error("IndexedDB get failed"));
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB tx failed"));
    });
  } finally {
    db.close();
  }
}

async function idbPutRecord(idb: IDBFactory, dbName: string, record: BaseFilesRecord): Promise<void> {
  const db = await openBaseDb(idb, dbName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BASE_STORE_NAME, "readwrite");
      tx.objectStore(BASE_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB put failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB tx aborted"));
    });
  } finally {
    db.close();
  }
}

async function idbDeletePrefix(idb: IDBFactory, dbName: string, prefix: string): Promise<void> {
  const db = await openBaseDb(idb, dbName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BASE_STORE_NAME, "readwrite");
      const store = tx.objectStore(BASE_STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        for (const k of keysReq.result) {
          if (typeof k === "string" && k.startsWith(prefix)) {
            store.delete(k);
          }
        }
      };
      keysReq.onerror = () => reject(keysReq.error ?? new Error("IndexedDB getAllKeys failed"));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB tx aborted"));
    });
  } finally {
    db.close();
  }
}

/**
 * Almacén de estado local de sincronización para web sobre `localStorage` e IndexedDB
 * (para los archivos del último punto común), con degradación segura en memoria si el
 * almacenamiento está bloqueado (p. ej. navegación privada o entornos sin IndexedDB).
 */
export class WebSyncStateStore implements SyncStateStore {
  private fallback: LocalSyncState | null = null;
  private baseFilesFallback = new Map<string, Map<string, Uint8Array>>();
  private readonly storage: WebStorageLike | null;
  private readonly idb: IDBFactory | null;

  constructor(
    storage?: WebStorageLike | null,
    private readonly key = "vnote:sync_state",
    idb?: IDBFactory | null,
    private readonly baseDbName = BASE_DB_NAME,
  ) {
    this.storage = storage === undefined ? defaultStorage() : storage;
    this.idb = idb === undefined ? defaultIndexedDb() : idb;
  }

  private baseRecordKey(destinationId: string): string {
    return `${this.key}::${destinationId}`;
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
    this.baseFilesFallback.clear();
    if (this.idb) {
      try {
        await idbDeletePrefix(this.idb, this.baseDbName, `${this.key}::`);
      } catch {
        // Degradación segura si IndexedDB está bloqueada
      }
    }
    const current = await this.load();
    if (!current) return;
    await this.save(withoutDestination(current));
  }

  async loadBaseFiles(destinationId: string): Promise<Map<string, Uint8Array>> {
    if (this.idb) {
      try {
        const record = await idbGetRecord(this.idb, this.baseDbName, this.baseRecordKey(destinationId));
        if (record) {
          const out = new Map<string, Uint8Array>();
          for (const entry of record.entries) {
            if (!Array.isArray(entry) || typeof entry[0] !== "string") continue;
            const bytes = toBytes(entry[1]);
            if (bytes) out.set(entry[0], bytes);
          }
          this.baseFilesFallback.set(destinationId, cloneFileMap(out));
          return out;
        }
      } catch {
        // Degradación segura si IndexedDB falla
      }
    }
    return cloneFileMap(this.baseFilesFallback.get(destinationId));
  }

  async saveBaseFiles(destinationId: string, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
    const filtered = filterBaseSnapshotFiles(files);
    this.baseFilesFallback.set(destinationId, cloneFileMap(filtered));
    if (!this.idb) return;
    try {
      await idbPutRecord(this.idb, this.baseDbName, {
        key: this.baseRecordKey(destinationId),
        entries: [...filtered.entries()],
      });
    } catch {
      // Degradación segura en memoria ante cuota llena o modo privado
    }
  }
}
