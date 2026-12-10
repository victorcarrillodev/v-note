import { describe, it, expect } from "vitest";
import { syncWithDestination } from "../../domain/destination";
import { LocalFolderDestination, type FolderSyncPort } from "./localFolderDestination";

const enc = new TextEncoder();
const dec = new TextDecoder();

function makeMemoryFolderPort() {
  const disk = new Map<string, Uint8Array>();
  const reads: string[] = [];
  const writes: string[] = [];
  const removes: string[] = [];
  let listCalls = 0;

  const port: FolderSyncPort = {
    label: "Carpeta Local",
    readFile: async (p) => {
      reads.push(p);
      return disk.get(p) ?? null;
    },
    writeFile: async (p, b) => {
      writes.push(p);
      disk.set(p, b);
    },
    removeFile: async (p) => {
      removes.push(p);
      disk.delete(p);
    },
    listFiles: async () => {
      listCalls++;
      return [...disk.keys()];
    },
  };

  return { port, disk, reads, writes, removes, getListCalls: () => listCalls };
}

describe("LocalFolderDestination (T-037)", () => {
  it("downloadFiles lee únicamente las rutas pedidas sin listar el resto de la carpeta", async () => {
    const mem = makeMemoryFolderPort();
    const dest = new LocalFolderDestination(mem.port);

    await syncWithDestination(
      dest,
      new Map([
        ["a.md", enc.encode("uno")],
        ["b.md", enc.encode("dos")],
        ["c.md", enc.encode("tres")],
      ]),
      100,
    );

    mem.reads.length = 0;
    const beforeList = mem.getListCalls();
    const res = await dest.downloadFiles(["a.md", "c.md", "inexistente.md"]);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);

    expect([...res.value.keys()].sort()).toEqual(["a.md", "c.md"]);
    expect(dec.decode(res.value.get("a.md"))).toBe("uno");
    expect(dec.decode(res.value.get("c.md"))).toBe("tres");
    expect(mem.reads).toEqual(["a.md", "c.md", "inexistente.md"]);
    expect(mem.getListCalls()).toBe(beforeList);
  });

  it("applyChanges con expectedRevision comprueba la revisión actual antes de escribir y devuelve REF_CONFLICT si cambió", async () => {
    const mem = makeMemoryFolderPort();
    const dest = new LocalFolderDestination(mem.port);

    // Primera escritura con expectedRevision: null (carpeta vacía)
    const r1 = await dest.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("v1"), sha256: "s1", size: 2 }],
      remove: [],
      nextManifest: { version: 4, revision: "rev-1", updatedAt: 100, files: { "a.md": { sha256: "s1", size: 2 } } },
      expectedRevision: null,
    });
    expect(r1.ok).toBe(true);

    // Simula otro equipo actualizando el manifiesto en la carpeta sincronizada
    mem.disk.set(
      "backup-manifest.json",
      enc.encode(JSON.stringify({ version: 4, revision: "rev-2", updatedAt: 150, files: { "a.md": { sha256: "s1", size: 2 } } })),
    );

    mem.writes.length = 0;
    mem.removes.length = 0;
    const conflict = await dest.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("local"), sha256: "s-local", size: 5 }],
      remove: ["b.md"],
      nextManifest: { version: 4, revision: "rev-3", updatedAt: 200, files: { "a.md": { sha256: "s-local", size: 5 } } },
      expectedRevision: "rev-1",
    });

    expect(conflict.ok).toBe(false);
    if (!conflict.ok) {
      expect(conflict.error.kind).toBe("REF_CONFLICT");
      expect(conflict.error.retryable).toBe(true);
    }
    expect(mem.writes).toEqual([]);
    expect(mem.removes).toEqual([]);

    // Con la revisión vigente sí escribe
    const okWrite = await dest.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("v3"), sha256: "s3", size: 2 }],
      remove: [],
      nextManifest: { version: 4, revision: "rev-3", updatedAt: 300, files: { "a.md": { sha256: "s3", size: 2 } } },
      expectedRevision: "rev-2",
    });
    expect(okWrite.ok).toBe(true);
  });
});
