import { describe, it, expect, beforeEach } from "vitest";
import type { LocalSyncState, SyncStateStore } from "./syncStatePort";

const enc = new TextEncoder();
const dec = new TextDecoder();

function sampleState(overrides: Partial<LocalSyncState> = {}): LocalSyncState {
  return {
    deviceId: "dev-1",
    deviceName: "Laptop de Vic",
    destinationFingerprint: "github:vic/notes",
    baseManifest: {
      version: 4,
      maxFormatVersion: 2,
      revision: "rev-1",
      updatedAt: 1000,
      files: {
        "app/workspaces.json": { sha256: "abc", size: 42 },
      },
    },
    tombstones: [
      { kind: "page", id: "p-1", workspaceId: "ws-1", deletedAt: 900, deviceId: "dev-1" },
    ],
    pendingConflicts: [
      {
        id: "c-1",
        workspaceId: "ws-1",
        originalPageId: "p-2",
        conflictPageId: "p-2-conflict-1234",
        title: "Nota (conflicto - Laptop, 2026-12-09 18:10)",
        sourceDeviceName: "Laptop",
        conflictAt: 950,
      },
    ],
    lastSyncAt: 1000,
    ...overrides,
  };
}

export function runSyncStateStoreContract(name: string, create: () => Promise<SyncStateStore>) {
  describe(`contrato SyncStateStore: ${name}`, () => {
    let store: SyncStateStore;

    beforeEach(async () => {
      store = await create();
    });

    it("devuelve null cuando no existe estado guardado", async () => {
      expect(await store.load()).toBeNull();
    });

    it("guarda y carga el estado completo incluyendo baseManifest, tombstones y conflictos", async () => {
      const state = sampleState();
      await store.save(state);
      const loaded = await store.load();
      expect(loaded).toEqual(state);
    });

    it("sobrescribe al guardar actualizaciones de baseManifest y lastSyncAt", async () => {
      await store.save(sampleState());
      const updated = sampleState({
        destinationFingerprint: "gdrive:root-1",
        baseManifest: {
          version: 4,
          revision: "rev-2",
          updatedAt: 2000,
          files: {},
        },
        lastSyncAt: 2000,
      });
      await store.save(updated);
      expect(await store.load()).toEqual(updated);
    });

    it("clearDestinationState limpia datos del destino y baseFiles conservando deviceId y deviceName", async () => {
      await store.save(sampleState({ deviceId: "dev-keep", deviceName: "Equipo Fijo" }));
      await store.saveBaseFiles(
        "github:vic/notes",
        new Map([
          ["workspaces/ws-1/data/p-1.json", enc.encode('{"id":"p-1","title":"Apuntes"}')],
          ["app/workspaces.json", enc.encode('{"version":4,"workspaces":[]}')],
        ]),
      );
      expect((await store.loadBaseFiles("github:vic/notes")).size).toBe(2);

      await store.clearDestinationState();
      expect(await store.load()).toEqual({
        deviceId: "dev-keep",
        deviceName: "Equipo Fijo",
        destinationFingerprint: null,
        baseManifest: null,
        tombstones: [],
        pendingConflicts: [],
        lastSyncAt: null,
      });
      expect((await store.loadBaseFiles("github:vic/notes")).size).toBe(0);
    });

    it("clearDestinationState sobre un almacén vacío no falla, mantiene null y limpia baseFiles", async () => {
      await store.saveBaseFiles(
        "local:/backup",
        new Map([["workspaces/ws-1/tags.json", enc.encode('{"tags":[]}')]]),
      );
      await store.clearDestinationState();
      expect(await store.load()).toBeNull();
      expect((await store.loadBaseFiles("local:/backup")).size).toBe(0);
    });

    it("loadBaseFiles devuelve un mapa vacío si nunca se guardaron archivos base para el destino", async () => {
      const files = await store.loadBaseFiles("github:inexistente");
      expect(files.size).toBe(0);
    });

    it("saveBaseFiles guarda solo archivos fusionables de texto/JSON y omite binarios assets/* y derivados", async () => {
      const input = new Map<string, Uint8Array>([
        ["app/workspaces.json", enc.encode('{"version":4,"workspaces":[{"id":"ws-1"}]}')],
        ["app/preferences.json", enc.encode('{"version":2,"entries":{"lang":{"value":"es-MX"}}}')],
        ["app/personal-dictionary.txt", enc.encode("canción\nñandú\n")],
        ["workspaces/ws-1/data/p-1.json", enc.encode('{"id":"p-1","title":"Sistemas — ñ"}')],
        ["workspaces/ws-1/stickies.json", enc.encode('{"boards":[],"groups":[],"notes":[]}')],
        ["workspaces/ws-1/tags.json", enc.encode('{"tags":[],"pageTags":[]}')],
        ["workspaces/ws-1/reminders.json", enc.encode('{"reminders":[]}')],
        ["workspaces/ws-1/asset-notes.json", enc.encode('{"notes":[]}')],
        ["workspaces/ws-1/databases/db-1.json", enc.encode('{"id":"db-1","rows":[]}')],
        ["workspaces/ws-1/assets/abcdef123456", new Uint8Array([0, 255, 1, 2, 3])],
        ["workspaces/ws-1/pages/nota.md", enc.encode("# Nota")],
        ["workspaces/ws-1/trash.json", enc.encode("[]")],
      ]);

      await store.saveBaseFiles("github:vic/notes", input);
      const loaded = await store.loadBaseFiles("github:vic/notes");

      expect([...loaded.keys()].sort()).toEqual([
        "app/personal-dictionary.txt",
        "app/preferences.json",
        "app/workspaces.json",
        "workspaces/ws-1/asset-notes.json",
        "workspaces/ws-1/data/p-1.json",
        "workspaces/ws-1/databases/db-1.json",
        "workspaces/ws-1/reminders.json",
        "workspaces/ws-1/stickies.json",
        "workspaces/ws-1/tags.json",
      ]);
      expect(dec.decode(loaded.get("workspaces/ws-1/data/p-1.json")!)).toBe('{"id":"p-1","title":"Sistemas — ñ"}');
      expect(dec.decode(loaded.get("app/personal-dictionary.txt")!)).toBe("canción\nñandú\n");
      expect(loaded.has("workspaces/ws-1/assets/abcdef123456")).toBe(false);
      expect(loaded.has("workspaces/ws-1/pages/nota.md")).toBe(false);
      expect(loaded.has("workspaces/ws-1/trash.json")).toBe(false);
    });

    it("saveBaseFiles reemplaza por completo las entradas previas y aísla destinos distintos", async () => {
      await store.saveBaseFiles(
        "dest-a",
        new Map([
          ["workspaces/ws-1/data/p-1.json", enc.encode('{"v":1}')],
          ["workspaces/ws-1/data/p-2.json", enc.encode('{"v":2}')],
        ]),
      );
      await store.saveBaseFiles(
        "dest-b",
        new Map([["workspaces/ws-1/data/p-b.json", enc.encode('{"v":"b"}')]]),
      );

      // Reemplaza dest-a sin p-2.json
      await store.saveBaseFiles(
        "dest-a",
        new Map([["workspaces/ws-1/data/p-1.json", enc.encode('{"v":10}')]]),
      );

      const loadedA = await store.loadBaseFiles("dest-a");
      expect([...loadedA.keys()]).toEqual(["workspaces/ws-1/data/p-1.json"]);
      expect(dec.decode(loadedA.get("workspaces/ws-1/data/p-1.json")!)).toBe('{"v":10}');

      const loadedB = await store.loadBaseFiles("dest-b");
      expect([...loadedB.keys()]).toEqual(["workspaces/ws-1/data/p-b.json"]);
      expect(dec.decode(loadedB.get("workspaces/ws-1/data/p-b.json")!)).toBe('{"v":"b"}');
    });

    it("mutar los buffers devueltos no corrompe los bytes almacenados", async () => {
      await store.saveBaseFiles(
        "dest-a",
        new Map([["workspaces/ws-1/data/p-1.json", enc.encode("original")]]),
      );
      const first = await store.loadBaseFiles("dest-a");
      first.get("workspaces/ws-1/data/p-1.json")![0] = 0x58;
      first.set("app/workspaces.json", enc.encode("extra"));

      const second = await store.loadBaseFiles("dest-a");
      expect(dec.decode(second.get("workspaces/ws-1/data/p-1.json")!)).toBe("original");
      expect(second.has("app/workspaces.json")).toBe(false);
    });
  });
}
