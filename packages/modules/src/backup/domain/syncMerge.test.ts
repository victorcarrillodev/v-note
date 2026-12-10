import { describe, it, expect } from "vitest";
import { stableJson } from "@vnote/shared";
import { sha256Hex, type RemoteManifest, type Tombstone } from "./destination";
import { parsePortablePreferences, toFlatPortablePreferences } from "./portablePrefs";
import {
  SUPPORTED_SYNC_FORMAT_VERSION,
  computeThreeWayMerge,
  type SyncDeviceInfo,
} from "./syncMerge";

const enc = new TextEncoder();
const dec = new TextDecoder();

const DEVICE_LOCAL: SyncDeviceInfo = { deviceId: "dev-a", deviceName: "Laptop" };

async function buildManifest(
  files: Map<string, Uint8Array>,
  opts: Partial<RemoteManifest> = {},
): Promise<RemoteManifest> {
  const entries: RemoteManifest["files"] = {};
  for (const [path, bytes] of files) {
    entries[path] = { sha256: await sha256Hex(bytes), size: bytes.byteLength };
  }
  return {
    version: 4,
    maxFormatVersion: 2,
    updatedAt: 1000,
    deviceId: "dev-b",
    deviceName: "Desktop",
    files: entries,
    ...opts,
  };
}

function pageBytes(overrides: Record<string, unknown> = {}): Uint8Array {
  return enc.encode(
    stableJson({
      id: "p1",
      parentId: "root",
      position: "a0",
      title: "Apuntes",
      icon: null,
      cover: null,
      kind: "page",
      favorite: false,
      createdAt: 100,
      updatedAt: 100,
      deletedAt: null,
      deletedRootId: null,
      blocks: [{ id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "base" }], children: [] }],
      ...overrides,
    }),
  );
}

describe("syncMerge / computeThreeWayMerge", () => {
  it("T-014: clasifica a 3 vías (sin cambios, solo remoto, solo local, mismo SHA en ambos lados)", async () => {
    const unchanged = pageBytes({ id: "p-same", title: "Igual" });
    const baseRemoteOnly = pageBytes({ id: "p-rem", title: "Remoto v1" });
    const baseLocalOnly = pageBytes({ id: "p-loc", title: "Local v1" });
    const baseBothSame = pageBytes({ id: "p-eq", title: "Ambos v1" });

    const baseFiles = new Map<string, Uint8Array>([
      ["workspaces/ws1/data/p-same.json", unchanged],
      ["workspaces/ws1/data/p-rem.json", baseRemoteOnly],
      ["workspaces/ws1/data/p-loc.json", baseLocalOnly],
      ["workspaces/ws1/data/p-eq.json", baseBothSame],
    ]);
    const base = await buildManifest(baseFiles, { updatedAt: 1000 });

    const updatedRemote = pageBytes({ id: "p-rem", title: "Remoto v2", updatedAt: 2000 });
    const updatedLocal = pageBytes({ id: "p-loc", title: "Local v2", updatedAt: 2100 });
    const bothEqual = pageBytes({ id: "p-eq", title: "Ambos v2", updatedAt: 2200 });
    const brandNewRemote = pageBytes({ id: "p-new-rem", title: "Nuevo remoto", updatedAt: 2300 });
    const brandNewLocal = pageBytes({ id: "p-new-loc", title: "Nuevo local", updatedAt: 2400 });

    const localFiles = new Map<string, Uint8Array>([
      ["workspaces/ws1/data/p-same.json", unchanged],
      ["workspaces/ws1/data/p-rem.json", baseRemoteOnly],
      ["workspaces/ws1/data/p-loc.json", updatedLocal],
      ["workspaces/ws1/data/p-eq.json", bothEqual],
      ["workspaces/ws1/data/p-new-loc.json", brandNewLocal],
    ]);

    const allRemoteFiles = new Map<string, Uint8Array>([
      ["workspaces/ws1/data/p-same.json", unchanged],
      ["workspaces/ws1/data/p-rem.json", updatedRemote],
      ["workspaces/ws1/data/p-loc.json", baseLocalOnly],
      ["workspaces/ws1/data/p-eq.json", bothEqual],
      ["workspaces/ws1/data/p-new-rem.json", brandNewRemote],
    ]);
    const remoteManifest = await buildManifest(allRemoteFiles, { updatedAt: 2500 });

    const res = await computeThreeWayMerge({
      base,
      localFiles,
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([
        ["workspaces/ws1/data/p-rem.json", updatedRemote],
        ["workspaces/ws1/data/p-eq.json", bothEqual],
        ["workspaces/ws1/data/p-new-rem.json", brandNewRemote],
      ]),
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const plan = res.value;
    expect(plan.conflicts).toEqual([]);
    expect(plan.warnings).toEqual([]);
    expect(plan.toDeleteLocally).toEqual([]);
    expect(plan.toRemoveRemotely).toEqual([]);
    expect(Array.from(plan.toApplyLocally.keys()).sort()).toEqual([
      "workspaces/ws1/data/p-new-rem.json",
      "workspaces/ws1/data/p-rem.json",
    ]);
    expect(Array.from(plan.toUpload.keys()).sort()).toEqual([
      "workspaces/ws1/data/p-loc.json",
      "workspaces/ws1/data/p-new-loc.json",
    ]);
  });

  it("T-015: resuelve conflicto de página conservando mayor updatedAt en original y creando copia de conflicto determinista", async () => {
    const basePage = pageBytes({ id: "p1", parentId: "folder-1", title: "Redes", updatedAt: 1000 });
    const base = await buildManifest(new Map([["workspaces/ws1/data/p1.json", basePage]]));

    const localPage = pageBytes({ id: "p1", parentId: "folder-1", title: "Redes", updatedAt: 2000, blocks: [{ id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "local" }], children: [] }] });
    const remotePage = pageBytes({ id: "p1", parentId: "folder-1", title: "Redes", updatedAt: 3500, blocks: [{ id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "remoto" }], children: [] }] });

    const conflictAt = Date.UTC(2026, 11, 9, 18, 10);
    const remoteManifest = await buildManifest(
      new Map([["workspaces/ws1/data/p1.json", remotePage]]),
      { updatedAt: 3500, deviceId: "dev-b", deviceName: "Desktop" },
    );

    const res = await computeThreeWayMerge({
      base,
      localFiles: new Map([["workspaces/ws1/data/p1.json", localPage]]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([["workspaces/ws1/data/p1.json", remotePage]]),
      device: DEVICE_LOCAL,
      nowMs: conflictAt,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const plan = res.value;
    // Remoto tiene mayor updatedAt (3500 > 2000) -> gana p1 en toApplyLocally
    expect(plan.toApplyLocally.get("workspaces/ws1/data/p1.json")).toEqual(remotePage);
    expect(plan.conflicts).toHaveLength(1);

    const c = plan.conflicts[0]!;
    expect(c.workspaceId).toBe("ws1");
    expect(c.originalPageId).toBe("p1");
    expect(c.conflictPageId.startsWith("p1-conflict-")).toBe(true);
    expect(c.conflictPath).toBe(`workspaces/ws1/data/${c.conflictPageId}.json`);
    expect(c.sourceDeviceName).toBe("Laptop");
    expect(c.title).toBe("Redes (conflicto - Laptop, 2026-12-09 18:10)");

    const conflictObj = JSON.parse(dec.decode(c.bytes)) as Record<string, unknown>;
    expect(conflictObj.id).toBe(c.conflictPageId);
    expect(conflictObj.parentId).toBe("folder-1");
    expect(conflictObj.title).toBe(c.title);

    expect(plan.toApplyLocally.has(c.conflictPath)).toBe(true);
    expect(plan.toUpload.has(c.conflictPath)).toBe(true);
  });

  it("T-016: fusiona databases/<id>.json sin conflicto en filas/propiedades distintas y registra conflicto en misma fila", async () => {
    const baseDb = {
      id: "db1",
      name: "Materias",
      pageId: "p-db",
      hostPageId: null,
      createdAt: 100,
      updatedAt: 1000,
      properties: [{ id: "pr1", name: "Estado", type: "text", position: "a0", config: {} }],
      views: [{ id: "v1", name: "Tabla", type: "table", position: "a0", config: {} }],
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 1000, values: { pr1: "base" } }],
      links: [],
    };
    const localDb = {
      ...baseDb,
      updatedAt: 2000,
      properties: [
        ...baseDb.properties,
        { id: "pr2", name: "Créditos", type: "number", position: "a1", config: {} },
      ],
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "local-edit" } },
        { pageId: "r2", position: "a1", createdAt: 200, updatedAt: 2000, values: { pr1: "fila-local" } },
      ],
    };
    const remoteDb = {
      ...baseDb,
      updatedAt: 2500,
      views: [
        ...baseDb.views,
        { id: "v2", name: "Tablero", type: "board", position: "a1", config: {} },
      ],
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2500, values: { pr1: "remote-edit" } },
        { pageId: "r3", position: "a2", createdAt: 300, updatedAt: 2500, values: { pr1: "fila-remota" } },
      ],
    };

    const dbPath = "workspaces/ws1/databases/db1.json";
    const base = await buildManifest(new Map([[dbPath, enc.encode(stableJson(baseDb))]]));
    const remoteBytes = enc.encode(stableJson(remoteDb));
    const remoteManifest = await buildManifest(new Map([[dbPath, remoteBytes]]), { updatedAt: 2500 });

    const res = await computeThreeWayMerge({
      base,
      localFiles: new Map([[dbPath, enc.encode(stableJson(localDb))]]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([[dbPath, remoteBytes]]),
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const mergedBytes = res.value.toApplyLocally.get(dbPath);
    expect(mergedBytes).toBeDefined();
    expect(res.value.toUpload.has(dbPath)).toBe(true);

    const merged = JSON.parse(dec.decode(mergedBytes!)) as typeof localDb;
    expect(merged.properties.map((p) => p.id)).toEqual(["pr1", "pr2"]);
    expect(merged.views.map((v) => v.id)).toEqual(["v1", "v2"]);
    expect(merged.rows.map((r) => r.pageId)).toEqual(["r1", "r2", "r3"]);
    // Fila r1 conserva el ganador (remoto, updatedAt 2500 > 2000)
    expect(merged.rows.find((r) => r.pageId === "r1")?.values.pr1).toBe("remote-edit");
    // Conflicto registrado por colisión en fila r1
    expect(res.value.conflicts.some((c) => c.originalPageId === "r1")).toBe(true);
  });

  it("T-017: fusiona app/preferences.json (LWW por clave) y app/workspaces.json (unión + LWW)", async () => {
    const basePrefs = enc.encode(stableJson({
      version: 2,
      entries: {
        theme: { value: "light", updatedAt: 1000, deviceId: "dev-a" },
        lang: { value: "es", updatedAt: 1000, deviceId: "dev-a" },
      },
    }));
    const localPrefs = enc.encode(stableJson({
      version: 2,
      entries: {
        theme: { value: "forest", updatedAt: 3000, deviceId: "dev-a" },
        lang: { value: "es", updatedAt: 1000, deviceId: "dev-a" },
      },
    }));
    const remotePrefs = enc.encode(stableJson({
      version: 2,
      entries: {
        theme: { value: "dark", updatedAt: 2000, deviceId: "dev-b" },
        lang: { value: "en", updatedAt: 3500, deviceId: "dev-b" },
      },
    }));

    const baseWs = enc.encode(stableJson({
      version: 4,
      workspaces: [{ id: "ws1", name: "Estudio", isCaptureDefault: true, updatedAt: 1000 }],
    }));
    const localWs = enc.encode(stableJson({
      version: 4,
      workspaces: [
        { id: "ws1", name: "Estudio Pro", isCaptureDefault: true, updatedAt: 3000 },
        { id: "ws-loc", name: "Local", isCaptureDefault: false, updatedAt: 3000 },
      ],
    }));
    const remoteWs = enc.encode(stableJson({
      version: 4,
      workspaces: [
        { id: "ws1", name: "Estudio Viejo", isCaptureDefault: true, updatedAt: 1500 },
        { id: "ws-rem", name: "Remoto", isCaptureDefault: false, updatedAt: 2500 },
      ],
    }));

    const base = await buildManifest(new Map([
      ["app/preferences.json", basePrefs],
      ["app/workspaces.json", baseWs],
    ]));
    const remoteManifest = await buildManifest(new Map([
      ["app/preferences.json", remotePrefs],
      ["app/workspaces.json", remoteWs],
    ]), { updatedAt: 3500 });

    const res = await computeThreeWayMerge({
      base,
      localFiles: new Map([
        ["app/preferences.json", localPrefs],
        ["app/workspaces.json", localWs],
      ]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([
        ["app/preferences.json", remotePrefs],
        ["app/workspaces.json", remoteWs],
      ]),
      device: DEVICE_LOCAL,
      nowMs: 4000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const mergedPrefsBytes = res.value.toApplyLocally.get("app/preferences.json");
    expect(mergedPrefsBytes).toBeDefined();
    expect(res.value.toUpload.has("app/preferences.json")).toBe(true);
    const flat = toFlatPortablePreferences(parsePortablePreferences(JSON.parse(dec.decode(mergedPrefsBytes!))));
    expect(flat).toEqual({ theme: "forest", lang: "en" });

    const mergedWsBytes = res.value.toApplyLocally.get("app/workspaces.json");
    expect(mergedWsBytes).toBeDefined();
    expect(res.value.toUpload.has("app/workspaces.json")).toBe(true);
    const wsPayload = JSON.parse(dec.decode(mergedWsBytes!)) as { workspaces: { id: string; name: string }[] };
    expect(wsPayload.workspaces.map((w) => w.id).sort()).toEqual(["ws-loc", "ws-rem", "ws1"]);
    expect(wsPayload.workspaces.find((w) => w.id === "ws1")?.name).toBe("Estudio Pro");
  });

  it("T-018: respeta lápidas de página y espacio (borrado limpio vs conservación ante edición offline)", async () => {
    const pDead = pageBytes({ id: "p-dead", title: "Sin cambios", updatedAt: 1000 });
    const pEdited = pageBytes({ id: "p-edited", title: "Editada offline", updatedAt: 2500 });
    const ws2Page = pageBytes({ id: "p-ws2", title: "Nota en ws2", updatedAt: 2800 });

    const base = await buildManifest(new Map([
      ["workspaces/ws1/data/p-dead.json", pDead],
      ["workspaces/ws1/data/p-edited.json", pageBytes({ id: "p-edited", title: "Base", updatedAt: 1000 })],
      ["workspaces/ws2/data/p-ws2.json", pageBytes({ id: "p-ws2", title: "Base ws2", updatedAt: 1000 })],
      ["workspaces/ws3/data/p-ws3.json", pageBytes({ id: "p-ws3", title: "Sin tocar ws3", updatedAt: 1000 })],
      ["app/workspaces.json", enc.encode(stableJson({
        version: 4,
        workspaces: [
          { id: "ws1", name: "Uno", isCaptureDefault: true },
          { id: "ws2", name: "Dos", isCaptureDefault: false },
          { id: "ws3", name: "Tres", isCaptureDefault: false },
        ],
      }))],
    ]));

    const tombstones: Tombstone[] = [
      { kind: "page", id: "p-dead", workspaceId: "ws1", deletedAt: 2000, deviceId: "dev-b" },
      { kind: "page", id: "p-edited", workspaceId: "ws1", deletedAt: 2000, deviceId: "dev-b" },
      { kind: "workspace", id: "ws2", deletedAt: 2000, deviceId: "dev-b" },
      { kind: "workspace", id: "ws3", deletedAt: 2000, deviceId: "dev-b" },
    ];

    const remoteAppWs = enc.encode(stableJson({
      version: 4,
      workspaces: [{ id: "ws1", name: "Uno", isCaptureDefault: true }],
    }));

    const remoteManifest = await buildManifest(
      new Map([["app/workspaces.json", remoteAppWs]]),
      { updatedAt: 2100, tombstones },
    );

    const res = await computeThreeWayMerge({
      base,
      localFiles: new Map([
        ["workspaces/ws1/data/p-dead.json", pDead],
        ["workspaces/ws1/data/p-edited.json", pEdited],
        ["workspaces/ws2/data/p-ws2.json", ws2Page],
        ["workspaces/ws3/data/p-ws3.json", pageBytes({ id: "p-ws3", title: "Sin tocar ws3", updatedAt: 1000 })],
        ["app/workspaces.json", enc.encode(stableJson({
          version: 4,
          workspaces: [
            { id: "ws1", name: "Uno", isCaptureDefault: true },
            { id: "ws2", name: "Dos", isCaptureDefault: false },
            { id: "ws3", name: "Tres", isCaptureDefault: false },
          ],
        }))],
      ]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([["app/workspaces.json", remoteAppWs]]),
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const plan = res.value;
    // p-dead y ws3 no tuvieron cambios offline -> borrado limpio
    expect(plan.toDeleteLocally).toContain("workspaces/ws1/data/p-dead.json");
    expect(plan.toDeleteLocally).toContain("workspaces/ws3/data/p-ws3.json");

    // p-edited tuvo edición offline -> conservada como copia de conflicto
    const pageConflict = plan.conflicts.find((c) => c.originalPageId === "p-edited");
    expect(pageConflict).toBeDefined();
    expect(plan.toUpload.has(pageConflict!.conflictPath)).toBe(true);

    // ws2 tuvo edición offline -> espacio recuperado con sufijo de conflicto
    const wsConflict = plan.conflicts.find((c) => c.originalPageId === "ws2");
    expect(wsConflict).toBeDefined();
    expect(wsConflict!.title).toContain("(conflicto - Laptop,");
    expect(plan.toUpload.has(`workspaces/${wsConflict!.workspaceId}/data/p-ws2.json`)).toBe(true);
    expect(plan.toDeleteLocally).toContain("workspaces/ws2/data/p-ws2.json");

    const finalAppWs = JSON.parse(dec.decode(plan.toUpload.get("app/workspaces.json")!)) as {
      workspaces: { id: string; name: string }[];
    };
    expect(finalAppWs.workspaces.some((w) => w.id === "ws3")).toBe(false);
    expect(finalAppWs.workspaces.some((w) => w.id === wsConflict!.workspaceId)).toBe(true);
  });

  it("T-019: rechaza maxFormatVersion superior con UNSUPPORTED_VERSION y tolera archivos remotos corruptos sin abortar", async () => {
    const validPage = pageBytes({ id: "p-ok", title: "Válida", updatedAt: 2000 });
    const badJson = enc.encode("{corrupto");

    const futureManifest = await buildManifest(new Map(), {
      maxFormatVersion: SUPPORTED_SYNC_FORMAT_VERSION + 1,
    });
    const versionRes = await computeThreeWayMerge({
      base: null,
      localFiles: new Map(),
      localTombstones: [],
      remoteManifest: futureManifest,
      remoteFiles: new Map(),
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });
    expect(versionRes.ok).toBe(false);
    if (!versionRes.ok) {
      expect(versionRes.error.kind).toBe("UNSUPPORTED_VERSION");
    }

    const remoteFiles = new Map<string, Uint8Array>([
      ["workspaces/ws1/data/p-bad.json", badJson],
      ["workspaces/ws1/databases/db-bad.json", badJson],
      ["app/preferences.json", badJson],
      ["app/workspaces.json", badJson],
      ["workspaces/ws1/data/p-ok.json", validPage],
    ]);
    const corruptManifest = await buildManifest(remoteFiles, { maxFormatVersion: SUPPORTED_SYNC_FORMAT_VERSION });

    const tolerantRes = await computeThreeWayMerge({
      base: null,
      localFiles: new Map(),
      localTombstones: [],
      remoteManifest: corruptManifest,
      remoteFiles,
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(tolerantRes.ok).toBe(true);
    if (!tolerantRes.ok) return;
    expect(tolerantRes.value.warnings.map((w) => w.path).sort()).toEqual([
      "app/preferences.json",
      "app/workspaces.json",
      "workspaces/ws1/data/p-bad.json",
      "workspaces/ws1/databases/db-bad.json",
    ]);
    expect(tolerantRes.value.warnings.every((w) => w.kind === "CORRUPT_REMOTE_FILE")).toBe(true);
    expect(tolerantRes.value.toApplyLocally.get("workspaces/ws1/data/p-ok.json")).toEqual(validPage);
  });
});
