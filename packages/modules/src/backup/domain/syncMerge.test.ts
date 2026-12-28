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

  it("T-015 (actualizada por Spec 018 §8, modifica RF-5.2 de Spec 007): mismo bloque editado conserva mayor updatedAt y guarda el perdedor en pageLosers sin crear copia de conflicto", async () => {
    const basePage = pageBytes({ id: "p1", parentId: "folder-1", title: "Redes", updatedAt: 1000 });
    const baseMap = new Map([["workspaces/ws1/data/p1.json", basePage]]);
    const base = await buildManifest(baseMap);

    const localPage = pageBytes({ id: "p1", parentId: "folder-1", title: "Redes", updatedAt: 2000, blocks: [{ id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "local" }], children: [] }] });
    const remotePage = pageBytes({ id: "p1", parentId: "folder-1", title: "Redes", updatedAt: 3500, blocks: [{ id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "remoto" }], children: [] }] });

    const conflictAt = Date.UTC(2026, 11, 9, 18, 10);
    const remoteManifest = await buildManifest(
      new Map([["workspaces/ws1/data/p1.json", remotePage]]),
      { updatedAt: 3500, deviceId: "dev-b", deviceName: "Desktop" },
    );

    const res = await computeThreeWayMerge({
      base,
      baseFiles: baseMap,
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
    // Spec 018 §8 modifica RF-5.2 de Spec 007: ya no se crea página duplicada "(conflicto - ...)"
    expect(plan.conflicts).toEqual([]);
    expect(plan.toApplyLocally.get("workspaces/ws1/data/p1.json")).toEqual(remotePage);
    expect(plan.toUpload.size).toBe(0);

    // La versión perdedora se registra en pageLosers para guardarla en «Versiones» (RF-103)
    expect(plan.pageLosers).toHaveLength(1);
    const loser = plan.pageLosers[0]!;
    expect(loser.workspaceId).toBe("ws1");
    expect(loser.pageId).toBe("p1");
    expect(loser.sourceDeviceName).toBe("Laptop");
    expect(loser.updatedAt).toBe(2000);
    expect(loser.page.blocks).toEqual([
      { id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "local" }], children: [] },
    ]);
  });

  it("T-016: fusiona databases/<id>.json sin conflicto fantasma en filas/propiedades (T-111)", async () => {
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
    // Fila r1 conserva el ganador (remoto, updatedAt 2500 > 2000) sin crear ConflictCopy fantasma (RF-100/102)
    expect(merged.rows.find((r) => r.pageId === "r1")?.values.pr1).toBe("remote-edit");
    expect(res.value.conflicts).toEqual([]);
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

function block(id: string, text: string) {
  return { id, type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children: [] };
}

describe("syncMerge / Spec 018 §8 (T-113: fusión por bloques, colecciones, .md derivado y conmutatividad)", () => {
  it("RF-98: diferencias solo en metadatos (updatedAt, position, favorite) se combinan sin pageLosers ni conflicts", async () => {
    const path = "workspaces/ws1/data/p1.json";
    const basePage = pageBytes({ id: "p1", position: "a0", favorite: false, updatedAt: 1000 });
    const baseFiles = new Map([[path, basePage]]);
    const base = await buildManifest(baseFiles);

    const localPage = pageBytes({ id: "p1", position: "a0", favorite: true, updatedAt: 2000 });
    const remotePage = pageBytes({ id: "p1", position: "b0", favorite: false, updatedAt: 2500 });
    const remoteManifest = await buildManifest(new Map([[path, remotePage]]), { updatedAt: 2500 });

    const res = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles: new Map([[path, localPage]]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([[path, remotePage]]),
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);
    expect(res.value.pageLosers).toEqual([]);

    const mergedBytes = res.value.toApplyLocally.get(path);
    expect(mergedBytes).toBeDefined();
    expect(res.value.toUpload.get(path)).toEqual(mergedBytes);
    const merged = JSON.parse(dec.decode(mergedBytes!)) as Record<string, unknown>;
    expect(merged.favorite).toBe(true);
    expect(merged.position).toBe("b0");
    expect(merged.updatedAt).toBe(2500);
  });

  it("RF-99: bloques distintos con baseFiles se combinan sin pageLosers ni conflicts y regeneran el .md", async () => {
    const dataPath = "workspaces/ws1/data/p1.json";
    const mdPath = "workspaces/ws1/pages/apuntes--p1.md";

    const basePage = pageBytes({ id: "p1", title: "Apuntes", updatedAt: 1000, blocks: [block("b1", "intro")] });
    const baseMd = enc.encode("intro\n");
    const baseFiles = new Map([
      [dataPath, basePage],
      [mdPath, baseMd],
    ]);
    const base = await buildManifest(baseFiles);

    const localPage = pageBytes({
      id: "p1",
      title: "Apuntes",
      updatedAt: 2000,
      blocks: [block("b1", "intro"), block("b2", "nota local")],
    });
    const localMd = enc.encode("intro\n\nnota local\n");

    const remotePage = pageBytes({
      id: "p1",
      title: "Apuntes",
      updatedAt: 2200,
      blocks: [block("b1", "intro"), block("b3", "nota remota")],
    });
    const remoteMd = enc.encode("intro\n\nnota remota\n");

    const remoteFiles = new Map([
      [dataPath, remotePage],
      [mdPath, remoteMd],
    ]);
    const remoteManifest = await buildManifest(remoteFiles, { updatedAt: 2200 });

    const res = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles: new Map([
        [dataPath, localPage],
        [mdPath, localMd],
      ]),
      localTombstones: [],
      remoteManifest,
      remoteFiles,
      device: DEVICE_LOCAL,
      nowMs: 5000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);
    expect(res.value.pageLosers).toEqual([]);

    const mergedPage = JSON.parse(dec.decode(res.value.toApplyLocally.get(dataPath)!)) as { blocks: { id: string }[] };
    expect(mergedPage.blocks.map((b) => b.id)).toEqual(["b1", "b2", "b3"]);
    expect(res.value.toUpload.get(dataPath)).toEqual(res.value.toApplyLocally.get(dataPath));

    // El .md se regenera desde la página combinada (contiene ambos bloques, no solo el local)
    const mergedMd = dec.decode(res.value.toUpload.get(mdPath)!);
    expect(mergedMd).toContain("intro");
    expect(mergedMd).toContain("nota local");
    expect(mergedMd).toContain("nota remota");
    expect(res.value.toApplyLocally.get(mdPath)).toEqual(res.value.toUpload.get(mdPath));
  });

  it("RF-100/103: mismo bloque editado en ambos lados conserva el más reciente y registra el perdedor en pageLosers", async () => {
    const path = "workspaces/ws1/data/p1.json";
    const basePage = pageBytes({ id: "p1", updatedAt: 1000, blocks: [block("b1", "base")] });
    const baseFiles = new Map([[path, basePage]]);
    const base = await buildManifest(baseFiles);

    const localPage = pageBytes({ id: "p1", updatedAt: 4000, blocks: [block("b1", "ganador local")] });
    const remotePage = pageBytes({ id: "p1", updatedAt: 2500, blocks: [block("b1", "perdedor remoto")] });
    const remoteManifest = await buildManifest(new Map([[path, remotePage]]), {
      updatedAt: 2500,
      deviceId: "dev-b",
      deviceName: "Linux",
    });

    const res = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles: new Map([[path, localPage]]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([[path, remotePage]]),
      device: DEVICE_LOCAL,
      localDeviceName: "Windows",
      nowMs: 5000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);
    expect(res.value.toApplyLocally.size).toBe(0);
    expect(res.value.toUpload.get(path)).toEqual(localPage);
    expect(res.value.pageLosers).toHaveLength(1);
    expect(res.value.pageLosers[0]).toMatchObject({
      workspaceId: "ws1",
      pageId: "p1",
      sourceDeviceName: "Linux",
      updatedAt: 2500,
    });
    expect(res.value.pageLosers[0]!.page.blocks).toEqual([block("b1", "perdedor remoto")]);
  });

  it("RF-101: borrar un bloque vs editarlo en el otro equipo -> gana la edición", async () => {
    const path = "workspaces/ws1/data/p1.json";
    const basePage = pageBytes({
      id: "p1",
      updatedAt: 1000,
      blocks: [block("b1", "fijo"), block("b2", "original")],
    });
    const baseFiles = new Map([[path, basePage]]);
    const base = await buildManifest(baseFiles);

    // Local borra b2 (más reciente); remoto edita b2
    const localPage = pageBytes({ id: "p1", updatedAt: 3000, blocks: [block("b1", "fijo")] });
    const remotePage = pageBytes({
      id: "p1",
      updatedAt: 2000,
      blocks: [block("b1", "fijo"), block("b2", "editado en remoto")],
    });
    const remoteManifest = await buildManifest(new Map([[path, remotePage]]), { updatedAt: 2000 });

    const res = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles: new Map([[path, localPage]]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([[path, remotePage]]),
      device: DEVICE_LOCAL,
      nowMs: 4000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);
    expect(res.value.pageLosers).toEqual([]);
    const merged = JSON.parse(dec.decode(res.value.toApplyLocally.get(path)!)) as { blocks: { id: string; content: { text: string }[] }[] };
    expect(merged.blocks.map((b) => b.id)).toEqual(["b1", "b2"]);
    expect(merged.blocks[1]!.content[0]!.text).toBe("editado en remoto");
  });

  it("T-109: sin baseFiles conserva los bloques de ambos lados sin crear copia de conflicto", async () => {
    const path = "workspaces/ws1/data/p1.json";
    const base = await buildManifest(new Map([[path, pageBytes({ id: "p1", updatedAt: 1000 })]]));

    const localPage = pageBytes({
      id: "p1",
      updatedAt: 2000,
      blocks: [block("b1", "base"), block("b-loc", "bloque local")],
    });
    const remotePage = pageBytes({
      id: "p1",
      updatedAt: 2500,
      blocks: [block("b1", "base"), block("b-rem", "bloque remoto")],
    });
    const remoteManifest = await buildManifest(new Map([[path, remotePage]]), { updatedAt: 2500 });

    const res = await computeThreeWayMerge({
      base,
      // Sin baseFiles -> modo sin base (T-109)
      localFiles: new Map([[path, localPage]]),
      localTombstones: [],
      remoteManifest,
      remoteFiles: new Map([[path, remotePage]]),
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);
    expect(res.value.pageLosers).toEqual([]);
    const merged = JSON.parse(dec.decode(res.value.toApplyLocally.get(path)!)) as { blocks: { id: string }[] };
    expect(merged.blocks.map((b) => b.id)).toContain("b-loc");
    expect(merged.blocks.map((b) => b.id)).toContain("b-rem");
  });

  it("RF-102/T-110: fusiona stickies.json, tags.json, reminders.json y asset-notes.json por elemento sin perder cambios remotos", async () => {
    const stickiesPath = "workspaces/ws1/stickies.json";
    const tagsPath = "workspaces/ws1/tags.json";
    const remindersPath = "workspaces/ws1/reminders.json";
    const assetNotesPath = "workspaces/ws1/asset-notes.json";

    const baseStickies = enc.encode(stableJson({
      boards: [{ id: "bd1", name: "Tablero", view_mode: "canvas", sort_order: 0, created_at: 100, updated_at: 100 }],
      groups: [],
      notes: [
        { id: "n1", board_id: "bd1", group_id: null, title: "Base", body: "v1", color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null, sort_order: 0, x: 10, y: 10, width: 200, height: 150, reminder_at: null, created_at: 100, updated_at: 100 },
      ],
    }));
    const localStickies = enc.encode(stableJson({
      boards: [{ id: "bd1", name: "Tablero", view_mode: "canvas", sort_order: 0, created_at: 100, updated_at: 100 }],
      groups: [],
      notes: [
        { id: "n1", board_id: "bd1", group_id: null, title: "Base", body: "v1", color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null, sort_order: 0, x: 10, y: 10, width: 200, height: 150, reminder_at: null, created_at: 100, updated_at: 100 },
        { id: "n-loc", board_id: "bd1", group_id: null, title: "Local", body: "loc", color: "#5f8efc", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null, sort_order: 1, x: 50, y: 50, width: 200, height: 150, reminder_at: null, created_at: 200, updated_at: 200 },
      ],
    }));
    const remoteStickies = enc.encode(stableJson({
      boards: [{ id: "bd1", name: "Tablero", view_mode: "canvas", sort_order: 0, created_at: 100, updated_at: 100 }],
      groups: [],
      notes: [
        { id: "n1", board_id: "bd1", group_id: null, title: "Base", body: "v1", color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null, sort_order: 0, x: 10, y: 10, width: 200, height: 150, reminder_at: null, created_at: 100, updated_at: 100 },
        { id: "n-rem", board_id: "bd1", group_id: null, title: "Remota", body: "rem", color: "#58d68d", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null, sort_order: 2, x: 90, y: 90, width: 200, height: 150, reminder_at: null, created_at: 210, updated_at: 210 },
      ],
    }));

    const baseTags = enc.encode(stableJson({
      tags: [{ id: "t1", name: "Base", color: "blue", createdAt: 100 }],
      assignments: [{ pageId: "p1", tagId: "t1" }],
    }));
    const localTags = enc.encode(stableJson({
      tags: [
        { id: "t1", name: "Base", color: "blue", createdAt: 100 },
        { id: "t-loc", name: "Local", color: "green", createdAt: 200 },
      ],
      assignments: [{ pageId: "p1", tagId: "t1" }, { pageId: "p1", tagId: "t-loc" }],
    }));
    const remoteTags = enc.encode(stableJson({
      tags: [
        { id: "t1", name: "Base", color: "blue", createdAt: 100 },
        { id: "t-rem", name: "Remota", color: "red", createdAt: 210 },
      ],
      assignments: [{ pageId: "p1", tagId: "t1" }, { pageId: "p1", tagId: "t-rem" }],
    }));

    const baseReminders = enc.encode(stableJson({
      tasks: [{ id: "tk1", source: "block", pageId: "p1", blockId: "b1", databaseId: null, title: "Base", due: null, remindAt: null, recurrence: null, done: false }],
      states: [],
    }));
    const localReminders = enc.encode(stableJson({
      tasks: [
        { id: "tk1", source: "block", pageId: "p1", blockId: "b1", databaseId: null, title: "Base", due: null, remindAt: null, recurrence: null, done: false },
        { id: "tk-loc", source: "block", pageId: "p1", blockId: "b2", databaseId: null, title: "Local", due: null, remindAt: null, recurrence: null, done: false },
      ],
      states: [],
    }));
    const remoteReminders = enc.encode(stableJson({
      tasks: [
        { id: "tk1", source: "block", pageId: "p1", blockId: "b1", databaseId: null, title: "Base", due: null, remindAt: null, recurrence: null, done: false },
        { id: "tk-rem", source: "block", pageId: "p1", blockId: "b3", databaseId: null, title: "Remota", due: null, remindAt: null, recurrence: null, done: false },
      ],
      states: [],
    }));

    const baseAssetNotes = enc.encode(stableJson({
      notes: [{ id: "an1", hash: "a".repeat(64), page: 1, x: 0.1, y: 0.1, w: 0.2, h: 0.1, text: "base", createdAt: 100 }],
    }));
    const localAssetNotes = enc.encode(stableJson({
      notes: [
        { id: "an1", hash: "a".repeat(64), page: 1, x: 0.1, y: 0.1, w: 0.2, h: 0.1, text: "base", createdAt: 100 },
        { id: "an-loc", hash: "a".repeat(64), page: 1, x: 0.3, y: 0.3, w: 0.2, h: 0.1, text: "local", createdAt: 200 },
      ],
    }));
    const remoteAssetNotes = enc.encode(stableJson({
      notes: [
        { id: "an1", hash: "a".repeat(64), page: 1, x: 0.1, y: 0.1, w: 0.2, h: 0.1, text: "base", createdAt: 100 },
        { id: "an-rem", hash: "a".repeat(64), page: 2, x: 0.2, y: 0.2, w: 0.2, h: 0.1, text: "remota", createdAt: 210 },
      ],
    }));

    const baseFiles = new Map([
      [stickiesPath, baseStickies],
      [tagsPath, baseTags],
      [remindersPath, baseReminders],
      [assetNotesPath, baseAssetNotes],
    ]);
    const localFiles = new Map([
      [stickiesPath, localStickies],
      [tagsPath, localTags],
      [remindersPath, localReminders],
      [assetNotesPath, localAssetNotes],
    ]);
    const remoteFiles = new Map([
      [stickiesPath, remoteStickies],
      [tagsPath, remoteTags],
      [remindersPath, remoteReminders],
      [assetNotesPath, remoteAssetNotes],
    ]);

    const base = await buildManifest(baseFiles, { updatedAt: 1000 });
    // nowMs (99_999) es muy superior a remoteManifest.updatedAt (1500): antes ganaba ciegamente lo local
    const remoteManifest = await buildManifest(remoteFiles, { updatedAt: 1500 });

    const res = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles,
      localTombstones: [],
      remoteManifest,
      remoteFiles,
      device: DEVICE_LOCAL,
      nowMs: 99_999,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);

    const stickies = JSON.parse(dec.decode(res.value.toApplyLocally.get(stickiesPath)!)) as { notes: { id: string }[] };
    expect(stickies.notes.map((n) => n.id)).toEqual(["n-loc", "n-rem", "n1"]);
    expect(res.value.toUpload.get(stickiesPath)).toEqual(res.value.toApplyLocally.get(stickiesPath));

    const tags = JSON.parse(dec.decode(res.value.toApplyLocally.get(tagsPath)!)) as { tags: { id: string }[] };
    expect(tags.tags.map((t) => t.id).sort()).toEqual(["t-loc", "t-rem", "t1"]);

    const reminders = JSON.parse(dec.decode(res.value.toApplyLocally.get(remindersPath)!)) as { tasks: { id: string }[] };
    expect(reminders.tasks.map((t) => t.id)).toEqual(["tk-loc", "tk-rem", "tk1"]);

    const assetNotes = JSON.parse(dec.decode(res.value.toApplyLocally.get(assetNotesPath)!)) as { notes: { id: string }[] };
    expect(assetNotes.notes.map((n) => n.id)).toEqual(["an-loc", "an1", "an-rem"]);
  });

  it("RF-111: conmutatividad de computeThreeWayMerge (perspectiva A vs perspectiva B produce el mismo archivo final y el mismo pageLoser)", async () => {
    const dataPath = "workspaces/ws1/data/p1.json";
    const mdPath = "workspaces/ws1/pages/tema--p1.md";
    const stickiesPath = "workspaces/ws1/stickies.json";
    const dbPath = "workspaces/ws1/databases/db1.json";

    const basePage = pageBytes({
      id: "p1",
      title: "Tema",
      updatedAt: 1000,
      blocks: [block("b1", "base-1"), block("b2", "base-2")],
    });
    const baseMd = enc.encode("base-1\n\nbase-2\n");
    const baseStickies = enc.encode(stableJson({
      boards: [{ id: "bd1", name: "Tab", view_mode: "canvas", sort_order: 0, created_at: 100, updated_at: 100 }],
      groups: [{ id: "g1", board_id: "bd1", title: "G", color: "#5f8efc", x: 0, y: 0, width: 200, height: 200 }],
      notes: [],
    }));
    const baseDb = enc.encode(stableJson({
      id: "db1",
      name: "DB",
      pageId: "p-db",
      hostPageId: null,
      createdAt: 100,
      updatedAt: 1000,
      properties: [{ id: "pr1", name: "A", type: "text", position: "a0", config: {} }],
      views: [{ id: "v1", name: "T", type: "table", position: "a0", config: {} }],
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 1000, values: { pr1: "base" } },
        { pageId: "r-del", position: "a1", createdAt: 100, updatedAt: 1000, values: { pr1: "borrar" } },
      ],
      links: [],
    }));

    const baseFiles = new Map([
      [dataPath, basePage],
      [mdPath, baseMd],
      [stickiesPath, baseStickies],
      [dbPath, baseDb],
    ]);
    const base = await buildManifest(baseFiles, { updatedAt: 1000 });

    const pageA = pageBytes({
      id: "p1",
      title: "Tema",
      updatedAt: 2000,
      blocks: [block("b1", "edit-A"), block("b2", "base-2"), block("b3", "solo-A")],
    });
    const mdA = enc.encode("edit-A\n\nbase-2\n\nsolo-A\n");
    const stickiesA = enc.encode(stableJson({
      boards: [{ id: "bd1", name: "Tab", view_mode: "canvas", sort_order: 0, created_at: 100, updated_at: 100 }],
      groups: [{ id: "g1", board_id: "bd1", title: "Grupo A", color: "#5f8efc", x: 10, y: 0, width: 200, height: 200 }],
      notes: [],
    }));
    const dbA = enc.encode(stableJson({
      id: "db1",
      name: "DB",
      pageId: "p-db",
      hostPageId: null,
      createdAt: 100,
      updatedAt: 2000,
      properties: [{ id: "pr1", name: "A", type: "text", position: "a0", config: {} }],
      views: [{ id: "v1", name: "T", type: "table", position: "a0", config: {} }],
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "edit-A" } }],
      links: [],
    }));

    const pageB = pageBytes({
      id: "p1",
      title: "Tema",
      updatedAt: 3000,
      blocks: [block("b1", "edit-B"), block("b2", "base-2"), block("b4", "solo-B")],
    });
    const mdB = enc.encode("edit-B\n\nbase-2\n\nsolo-B\n");
    const stickiesB = enc.encode(stableJson({
      boards: [{ id: "bd1", name: "Tab", view_mode: "canvas", sort_order: 0, created_at: 100, updated_at: 100 }],
      groups: [{ id: "g1", board_id: "bd1", title: "Grupo B", color: "#5f8efc", x: 0, y: 20, width: 200, height: 200 }],
      notes: [],
    }));
    const dbB = enc.encode(stableJson({
      id: "db1",
      name: "DB",
      pageId: "p-db",
      hostPageId: null,
      createdAt: 100,
      updatedAt: 3000,
      properties: [{ id: "pr1", name: "A", type: "text", position: "a0", config: {} }],
      views: [{ id: "v1", name: "T", type: "table", position: "a0", config: {} }],
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 3000, values: { pr1: "edit-B" } },
        { pageId: "r-del", position: "a1", createdAt: 100, updatedAt: 1000, values: { pr1: "borrar" } },
      ],
      links: [],
    }));

    const filesA = new Map([
      [dataPath, pageA],
      [mdPath, mdA],
      [stickiesPath, stickiesA],
      [dbPath, dbA],
    ]);
    const filesB = new Map([
      [dataPath, pageB],
      [mdPath, mdB],
      [stickiesPath, stickiesB],
      [dbPath, dbB],
    ]);

    const devA: SyncDeviceInfo = { deviceId: "dev-win", deviceName: "Windows" };
    const devB: SyncDeviceInfo = { deviceId: "dev-lin", deviceName: "Linux" };

    const manifestA = await buildManifest(filesA, { updatedAt: 2000, deviceId: devA.deviceId, deviceName: devA.deviceName });
    const manifestB = await buildManifest(filesB, { updatedAt: 3000, deviceId: devB.deviceId, deviceName: devB.deviceName });

    // Perspectiva A (local = A, remote = B)
    const resA = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles: filesA,
      localTombstones: [],
      remoteManifest: manifestB,
      remoteFiles: filesB,
      device: devA,
      nowMs: 10_000,
    });
    // Perspectiva B (local = B, remote = A)
    const resB = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles: filesB,
      localTombstones: [],
      remoteManifest: manifestA,
      remoteFiles: filesA,
      device: devB,
      nowMs: 20_000,
    });

    expect(resA.ok).toBe(true);
    expect(resB.ok).toBe(true);
    if (!resA.ok || !resB.ok) return;

    const resolveFinal = (initial: Map<string, Uint8Array>, plan: typeof resA.value) => {
      const out = new Map(initial);
      for (const p of plan.toDeleteLocally) out.delete(p);
      for (const [p, b] of plan.toApplyLocally) out.set(p, b);
      for (const [p, b] of plan.toUpload) out.set(p, b);
      return out;
    };

    const finalA = resolveFinal(filesA, resA.value);
    const finalB = resolveFinal(filesB, resB.value);

    expect([...finalA.keys()].sort()).toEqual([...finalB.keys()].sort());
    for (const key of finalA.keys()) {
      expect(dec.decode(finalA.get(key)!)).toBe(dec.decode(finalB.get(key)!));
    }

    // Mismo loserSnapshot en ambos sentidos (A perdió b1 frente a B)
    expect(resA.value.conflicts).toEqual([]);
    expect(resB.value.conflicts).toEqual([]);
    expect(resA.value.pageLosers).toEqual(resB.value.pageLosers);
    expect(resA.value.pageLosers).toHaveLength(1);
    expect(resA.value.pageLosers[0]!.sourceDeviceName).toBe("Windows");
    expect(resA.value.pageLosers[0]!.updatedAt).toBe(2000);

    // En la base de datos con baseFiles, r-del borrada en A (sin editar en B) desaparece en ambos
    const finalDb = JSON.parse(dec.decode(finalA.get(dbPath)!)) as { rows: { pageId: string }[] };
    expect(finalDb.rows.map((r) => r.pageId)).toEqual(["r1"]);
  });

  it("regenera .md y elimina ruta .md obsoleta cuando la página combinada cambia de título", async () => {
    const dataPath = "workspaces/ws1/data/p1.json";
    const oldMdPath = "workspaces/ws1/pages/redes--p1.md";
    const newMdPath = "workspaces/ws1/pages/redes-avanzadas--p1.md";

    const basePage = pageBytes({ id: "p1", title: "Redes", updatedAt: 1000, blocks: [block("b1", "base")] });
    const baseFiles = new Map([
      [dataPath, basePage],
      [oldMdPath, enc.encode("base\n")],
    ]);
    const base = await buildManifest(baseFiles);

    // Local edita un bloque manteniendo el título "Redes"
    const localPage = pageBytes({
      id: "p1",
      title: "Redes",
      updatedAt: 2000,
      blocks: [block("b1", "base"), block("b2", "bloque local")],
    });
    const localFiles = new Map([
      [dataPath, localPage],
      [oldMdPath, enc.encode("base\n\nbloque local\n")],
    ]);

    // Remoto renombra a "Redes avanzadas"
    const remotePage = pageBytes({
      id: "p1",
      title: "Redes avanzadas",
      updatedAt: 2500,
      blocks: [block("b1", "base")],
    });
    const remoteFiles = new Map([
      [dataPath, remotePage],
      [newMdPath, enc.encode("base\n")],
    ]);
    const remoteManifest = await buildManifest(remoteFiles, { updatedAt: 2500 });

    const res = await computeThreeWayMerge({
      base,
      baseFiles,
      localFiles,
      localTombstones: [],
      remoteManifest,
      remoteFiles,
      device: DEVICE_LOCAL,
      nowMs: 3000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.conflicts).toEqual([]);
    expect(res.value.toDeleteLocally).toContain(oldMdPath);
    expect(res.value.toUpload.has(oldMdPath)).toBe(false);

    const regeneratedMd = dec.decode(res.value.toUpload.get(newMdPath)!);
    expect(regeneratedMd).toContain("base");
    expect(regeneratedMd).toContain("bloque local");
    expect(res.value.toApplyLocally.get(newMdPath)).toEqual(res.value.toUpload.get(newMdPath));
  });
});
