import { describe, it, expect, beforeEach } from "vitest";
import type { LocalSyncState, SyncStateStore } from "../../ports/syncStatePort";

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

    it("clearDestinationState limpia datos del destino conservando deviceId y deviceName", async () => {
      await store.save(sampleState({ deviceId: "dev-keep", deviceName: "Equipo Fijo" }));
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
    });

    it("clearDestinationState sobre un almacén vacío no falla y mantiene null", async () => {
      await store.clearDestinationState();
      expect(await store.load()).toBeNull();
    });
  });
}
