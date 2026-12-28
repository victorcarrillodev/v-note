import { describe, it, expect } from "vitest";
import { stableJson } from "@vnote/shared";
import { validateDatabases, type DbFile } from "./databases";
import { mergeDatabaseJsonObjects, mergeDatabaseObjects } from "./syncMergeDatabases";
import type { ConflictCopy, JsonObject, MergeInput } from "./syncMergeShared";

function baseDatabase(): DbFile {
  return {
    id: "db1",
    name: "Materias",
    pageId: "p-db",
    hostPageId: null,
    createdAt: 100,
    updatedAt: 1000,
    properties: [
      { id: "pr1", name: "Estado", type: "text", position: "a0", config: {} },
      { id: "pr2", name: "Nota", type: "number", position: "a1", config: {} },
      { id: "pr3", name: "Extra", type: "text", position: "a2", config: {} },
    ],
    views: [{ id: "v1", name: "Tabla", type: "table", position: "a0", config: {} }],
    rows: [
      { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 1000, values: { pr1: "pendiente", pr2: 5 } },
      { pageId: "r-del", position: "a1", createdAt: 100, updatedAt: 1000, values: { pr1: "sin-tocar" } },
      { pageId: "r-edit-del", position: "a2", createdAt: 100, updatedAt: 1000, values: { pr1: "base" } },
    ],
    links: [],
  };
}

function mergeCommutative(baseDb: JsonObject | undefined, a: JsonObject, b: JsonObject): DbFile {
  const ab = mergeDatabaseJsonObjects({ baseDb, localDb: a, remoteDb: b });
  const ba = mergeDatabaseJsonObjects({ baseDb, localDb: b, remoteDb: a });
  expect(stableJson(ab)).toBe(stableJson(ba));
  return ab as unknown as DbFile;
}

describe("syncMergeDatabases (T-111, RF-100/101/102/111)", () => {
  it("propiedades distintas de la misma fila se combinan limpiamente (con base y sin base)", () => {
    const base = baseDatabase();
    const a: DbFile = {
      ...base,
      updatedAt: 2000,
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "en curso", pr2: 5 } },
      ],
    };
    const b: DbFile = {
      ...base,
      updatedAt: 2500,
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2500, values: { pr1: "pendiente", pr2: 10, pr3: "ok" } },
      ],
    };

    const merged = mergeCommutative(base as unknown as JsonObject, a as unknown as JsonObject, b as unknown as JsonObject);
    expect(merged.rows).toHaveLength(1);
    expect(merged.rows[0]!.values).toEqual({ pr1: "en curso", pr2: 10, pr3: "ok" });
    expect(merged.rows[0]!.updatedAt).toBe(2500);

    // Sin base: propiedades exclusivas de cada lado también se combinan
    const noBaseA: DbFile = {
      ...base,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "solo-A" } }],
    };
    const noBaseB: DbFile = {
      ...base,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2500, values: { pr2: 9 } }],
    };
    const mergedNoBase = mergeCommutative(undefined, noBaseA as unknown as JsonObject, noBaseB as unknown as JsonObject);
    expect(mergedNoBase.rows[0]!.values).toEqual({ pr1: "solo-A", pr2: 9 });
  });

  it("misma propiedad editada en ambos lados -> gana la fila más reciente sin generar ConflictCopy fantasma", async () => {
    const base = baseDatabase();
    const a: DbFile = {
      ...base,
      updatedAt: 2000,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "edit-A", pr2: 5 } }],
    };
    const b: DbFile = {
      ...base,
      updatedAt: 3000,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 3000, values: { pr1: "edit-B", pr2: 5 } }],
    };

    const conflicts: ConflictCopy[] = [];
    const fakeInput: MergeInput = {
      base: null,
      localFiles: new Map(),
      localTombstones: [],
      remoteManifest: { version: 4, maxFormatVersion: 2, updatedAt: 3000, deviceId: "dev-b", deviceName: "Linux", files: {} },
      remoteFiles: new Map(),
      device: { deviceId: "dev-a", deviceName: "Windows" },
      nowMs: 4000,
    };

    const bytes = await mergeDatabaseObjects({
      workspaceId: "ws1",
      baseDb: base as unknown as JsonObject,
      localDb: a as unknown as JsonObject,
      remoteDb: b as unknown as JsonObject,
      input: fakeInput,
      conflicts,
    });

    expect(conflicts).toEqual([]);
    const merged = JSON.parse(new TextDecoder().decode(bytes)) as DbFile;
    expect(merged.rows.find((r) => r.pageId === "r1")?.values.pr1).toBe("edit-B");

    // Empate exacto de updatedAt: desempate determinista y conmutativo
    const tieA: DbFile = {
      ...base,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "alfa" } }],
    };
    const tieB: DbFile = {
      ...base,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2000, values: { pr1: "zeta" } }],
    };
    const mergedTie = mergeCommutative(base as unknown as JsonObject, tieA as unknown as JsonObject, tieB as unknown as JsonObject);
    expect(["alfa", "zeta"]).toContain(mergedTie.rows[0]!.values.pr1);
  });

  it("RF-101: borrar fila vs editar fila -> gana la edición; borrar fila sin tocar -> se borra", () => {
    const base = baseDatabase();
    const a: DbFile = {
      ...base,
      updatedAt: 3000,
      // A borra r-del y r-edit-del
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 1000, values: { pr1: "pendiente", pr2: 5 } }],
    };
    const b: DbFile = {
      ...base,
      updatedAt: 2000,
      // B deja r-del intacta y edita r-edit-del
      rows: [
        { pageId: "r1", position: "a0", createdAt: 100, updatedAt: 1000, values: { pr1: "pendiente", pr2: 5 } },
        { pageId: "r-del", position: "a1", createdAt: 100, updatedAt: 1000, values: { pr1: "sin-tocar" } },
        { pageId: "r-edit-del", position: "a2", createdAt: 100, updatedAt: 2000, values: { pr1: "editada-B" } },
      ],
    };

    const merged = mergeCommutative(base as unknown as JsonObject, a as unknown as JsonObject, b as unknown as JsonObject);
    expect(merged.rows.map((r) => r.pageId)).toEqual(["r1", "r-edit-del"]);
    expect(merged.rows.find((r) => r.pageId === "r-edit-del")?.values.pr1).toBe("editada-B");
  });

  it("RF-101: borrar propiedad en A mientras B edita una celda de esa propiedad resucita la propiedad y pasa validateDatabases", () => {
    const base = baseDatabase();
    const a: DbFile = {
      ...base,
      updatedAt: 2000,
      properties: base.properties.filter((p) => p.id !== "pr3"),
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 1000, values: { pr1: "pendiente", pr2: 5 } }],
    };
    const b: DbFile = {
      ...base,
      updatedAt: 2500,
      rows: [{ pageId: "r1", position: "a0", createdAt: 100, updatedAt: 2500, values: { pr1: "pendiente", pr2: 5, pr3: "valor-importante" } }],
    };

    const merged = mergeCommutative(base as unknown as JsonObject, a as unknown as JsonObject, b as unknown as JsonObject);
    expect(merged.properties.map((p) => p.id)).toContain("pr3");
    expect(merged.rows[0]!.values.pr3).toBe("valor-importante");

    const valid = validateDatabases(
      [{ path: "databases/db1.json", data: merged }],
      undefined,
      new Set(["p-db", "r1"]),
    );
    expect(valid.ok).toBe(true);
  });
});
