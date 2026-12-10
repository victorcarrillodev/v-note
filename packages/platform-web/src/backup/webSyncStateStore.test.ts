import { describe, it, expect } from "vitest";
import { runSyncStateStoreContract } from "@vnote/modules/backup/contract/syncStateStore";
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

runSyncStateStoreContract("WebSyncStateStore", async () => {
  return new WebSyncStateStore(createMemoryWebStorage());
});

describe("WebSyncStateStore (degradación segura)", () => {
  it("degrada de forma segura a memoria si localStorage está bloqueado o lanza error", async () => {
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

    const store = new WebSyncStateStore(blocked);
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

    const loaded = await store.load();
    expect(loaded?.deviceId).toBe("web-1");
    expect(loaded?.destinationFingerprint).toBe("dropbox:app");

    await store.clearDestinationState();
    const cleared = await store.load();
    expect(cleared?.deviceId).toBe("web-1");
    expect(cleared?.destinationFingerprint).toBeNull();
  });

  it("tolera JSON corrupto en almacenamiento sin lanzar", async () => {
    const storage = createMemoryWebStorage();
    storage.setItem("vnote:sync_state", "{no-valido");
    const store = new WebSyncStateStore(storage);
    expect(await store.load()).toBeNull();
  });
});
