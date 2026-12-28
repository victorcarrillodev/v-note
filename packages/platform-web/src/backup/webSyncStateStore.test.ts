import { describe, it, expect } from "vitest";
import { runSyncStateStoreContract } from "@vnote/modules/backup/contract/syncStatePort";
import { WebSyncStateStore, type WebStorageLike } from "./webSyncStateStore";

function createMemoryWebStorage(): WebStorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

/** Simula `IDBFactory` mínimo en memoria para probar persistencia real entre instancias sin depender del navegador. */
function createFakeIndexedDb(): { idb: IDBFactory; stores: Map<string, Map<string, unknown>> } {
  const stores = new Map<string, Map<string, unknown>>();

  const idb = {
    open(dbName: string) {
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        let dbStore = stores.get(dbName);
        const existed = dbStore !== undefined;
        if (!dbStore) {
          dbStore = new Map<string, unknown>();
          stores.set(dbName, dbStore);
        }
        const activeStore = dbStore;
        const db = {
          objectStoreNames: {
            contains: (name: string) => existed && name === "base_files",
          },
          createObjectStore: () => ({}),
          close: () => {},
          transaction: () => {
            const tx: Record<string, unknown> = {};
            let scheduled = false;
            const scheduleComplete = () => {
              if (scheduled) return;
              scheduled = true;
              queueMicrotask(() => {
                (tx.oncomplete as (() => void) | undefined)?.();
              });
            };
            tx.objectStore = () => ({
              get(key: string) {
                const r: Record<string, unknown> = {};
                queueMicrotask(() => {
                  const val = activeStore.get(key);
                  r.result = val === undefined ? undefined : structuredClone(val);
                  (r.onsuccess as (() => void) | undefined)?.();
                });
                return r;
              },
              put(record: { key: string }) {
                activeStore.set(record.key, structuredClone(record));
                scheduleComplete();
                return {};
              },
              getAllKeys() {
                const r: Record<string, unknown> = {};
                queueMicrotask(() => {
                  r.result = [...activeStore.keys()];
                  (r.onsuccess as (() => void) | undefined)?.();
                  scheduleComplete();
                });
                return r;
              },
              delete(key: string) {
                activeStore.delete(key);
                scheduleComplete();
                return {};
              },
            });
            return tx;
          },
        };
        req.result = db;
        if (!existed) (req.onupgradeneeded as (() => void) | undefined)?.();
        (req.onsuccess as (() => void) | undefined)?.();
      });
      return req;
    },
  } as unknown as IDBFactory;

  return { idb, stores };
}

runSyncStateStoreContract("WebSyncStateStore (memoria / sin IndexedDB)", async () => {
  return new WebSyncStateStore(createMemoryWebStorage(), "vnote:sync_state", null);
});

runSyncStateStoreContract("WebSyncStateStore (IndexedDB)", async () => {
  const { idb } = createFakeIndexedDb();
  return new WebSyncStateStore(createMemoryWebStorage(), "vnote:sync_state", idb);
});

describe("WebSyncStateStore (IndexedDB y degradación segura)", () => {
  it("persiste baseFiles en IndexedDB entre instancias nuevas y los borra al hacer clearDestinationState", async () => {
    const storage = createMemoryWebStorage();
    const { idb } = createFakeIndexedDb();
    const enc = new TextEncoder();
    const dec = new TextDecoder();

    const first = new WebSyncStateStore(storage, "vnote:sync_state", idb);
    await first.saveBaseFiles(
      "github:vic/notes",
      new Map([["workspaces/ws-1/data/p-1.json", enc.encode('{"title":"Persistido"}')]]),
    );

    const reopened = new WebSyncStateStore(storage, "vnote:sync_state", idb);
    const loaded = await reopened.loadBaseFiles("github:vic/notes");
    expect(dec.decode(loaded.get("workspaces/ws-1/data/p-1.json")!)).toBe('{"title":"Persistido"}');

    await reopened.clearDestinationState();
    const afterClear = new WebSyncStateStore(storage, "vnote:sync_state", idb);
    expect((await afterClear.loadBaseFiles("github:vic/notes")).size).toBe(0);
  });

  it("degrada de forma segura a memoria si localStorage e IndexedDB están bloqueados o lanzan error", async () => {
    const blocked: WebStorageLike = {
      getItem: () => {
        throw new Error("SecurityError: storage blocked");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    const blockedIdb = {
      open: () => {
        throw new Error("SecurityError: indexedDB blocked");
      },
    } as unknown as IDBFactory;

    const store = new WebSyncStateStore(blocked, "vnote:sync_state", blockedIdb);
    expect(await store.load()).toBeNull();

    await store.save({
      deviceId: "web-1",
      deviceName: "Navegador",
      destinationFingerprint: "dropbox:app",
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [],
      lastSyncAt: 5000,
    });
    await store.saveBaseFiles(
      "dropbox:app",
      new Map([["app/workspaces.json", new TextEncoder().encode('{"version":4,"workspaces":[]}')]]),
    );

    const loaded = await store.load();
    expect(loaded?.deviceId).toBe("web-1");
    expect(loaded?.destinationFingerprint).toBe("dropbox:app");
    expect((await store.loadBaseFiles("dropbox:app")).has("app/workspaces.json")).toBe(true);

    await store.clearDestinationState();
    const cleared = await store.load();
    expect(cleared?.deviceId).toBe("web-1");
    expect(cleared?.destinationFingerprint).toBeNull();
    expect((await store.loadBaseFiles("dropbox:app")).size).toBe(0);
  });

  it("tolera JSON corrupto en almacenamiento sin lanzar", async () => {
    const storage = createMemoryWebStorage();
    storage.setItem("vnote:sync_state", "{no-valido");
    const store = new WebSyncStateStore(storage, "vnote:sync_state", null);
    expect(await store.load()).toBeNull();
  });
});
