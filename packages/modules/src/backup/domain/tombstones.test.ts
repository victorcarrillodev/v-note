import { describe, it, expect } from "vitest";
import type { Tombstone } from "./destination";
import {
  DEFAULT_TOMBSTONE_RETENTION_DAYS,
  evaluateTombstone,
  mergeTombstones,
} from "./tombstones";

const DAY_MS = 86_400_000;

describe("tombstones", () => {
  it("une lápidas locales y remotas sin duplicados, conserva mayor deletedAt, desempata por deviceId y ordena por kind e id", () => {
    const local: Tombstone[] = [
      { kind: "workspace", id: "ws-2", deletedAt: 2000, deviceId: "dev-b" },
      { kind: "page", id: "p-2", workspaceId: "ws-1", deletedAt: 1000, deviceId: "dev-a" },
      { kind: "page", id: "p-3", workspaceId: "ws-1", deletedAt: 3000, deviceId: "dev-a" },
    ];
    const remote: Tombstone[] = [
      { kind: "page", id: "p-2", workspaceId: "ws-1", deletedAt: 2500, deviceId: "dev-b" },
      { kind: "page", id: "p-1", workspaceId: "ws-1", deletedAt: 1500, deviceId: "dev-b" },
      { kind: "page", id: "p-3", workspaceId: "ws-1", deletedAt: 3000, deviceId: "dev-z" },
    ];

    const merged = mergeTombstones(local, remote, 5000);

    expect(merged).toEqual([
      { kind: "page", id: "p-1", workspaceId: "ws-1", deletedAt: 1500, deviceId: "dev-b" },
      { kind: "page", id: "p-2", workspaceId: "ws-1", deletedAt: 2500, deviceId: "dev-b" },
      { kind: "page", id: "p-3", workspaceId: "ws-1", deletedAt: 3000, deviceId: "dev-z" },
      { kind: "workspace", id: "ws-2", deletedAt: 2000, deviceId: "dev-b" },
    ]);

    // Conmutatividad en el desempate
    const reversed = mergeTombstones(remote, local, 5000);
    expect(reversed).toEqual(merged);
  });

  it("poda lápidas vencidas (> 90 días por defecto) y conserva las vigentes", () => {
    expect(DEFAULT_TOMBSTONE_RETENTION_DAYS).toBe(90);

    const nowMs = 100 * DAY_MS;
    const entries: Tombstone[] = [
      { kind: "page", id: "expired", workspaceId: "ws-1", deletedAt: nowMs - (90 * DAY_MS + 1), deviceId: "dev-a" },
      { kind: "page", id: "boundary", workspaceId: "ws-1", deletedAt: nowMs - 90 * DAY_MS, deviceId: "dev-a" },
      { kind: "page", id: "fresh", workspaceId: "ws-1", deletedAt: nowMs - 10 * DAY_MS, deviceId: "dev-a" },
    ];

    const merged = mergeTombstones(entries, [], nowMs);
    expect(merged.map((t) => t.id)).toEqual(["boundary", "fresh"]);

    const customMerged = mergeTombstones(entries, [], nowMs, 15);
    expect(customMerged.map((t) => t.id)).toEqual(["fresh"]);
  });

  it("evaluateTombstone devuelve none, delete o preserve_conflict según edición offline", () => {
    const tombstones: Tombstone[] = [
      { kind: "page", id: "p-1", workspaceId: "ws-1", deletedAt: 2000, deviceId: "dev-a" },
      { kind: "workspace", id: "ws-9", deletedAt: 5000, deviceId: "dev-a" },
    ];

    // Sin lápida -> none
    expect(evaluateTombstone(tombstones, "page", "p-other", 1000, true)).toBe("none");

    // Lápida más reciente que la versión local sin modificación offline -> delete
    expect(evaluateTombstone(tombstones, "page", "p-1", 1500, true)).toBe("delete");
    expect(evaluateTombstone(tombstones, "page", "p-1", 2000, true)).toBe("delete");
    expect(evaluateTombstone(tombstones, "page", "p-1", null, false)).toBe("delete");

    // Edición local más reciente que la lápida -> preserve_conflict
    expect(evaluateTombstone(tombstones, "page", "p-1", 2500, true)).toBe("preserve_conflict");

    // Edición local offline con reloj desfasado (localUpdatedAt <= deletedAt) pero modificada respecto a base -> preserve_conflict
    expect(evaluateTombstone(tombstones, "page", "p-1", 1200, true, true)).toBe("preserve_conflict");

    // Espacio borrado pero modificado offline -> preserve_conflict
    expect(evaluateTombstone(tombstones, "workspace", "ws-9", 3000, true, true)).toBe("preserve_conflict");
  });
});
