import { describe, it, expect } from "vitest";
import { MANIFEST_PATH, syncWithDestination } from "../../domain/destination";
import { LocalFolderDestination, type FolderSyncPort } from "./localFolderDestination";
import { ASSETS_BUNDLE_NAME, DATA_BUNDLE_NAME, PackedDestination } from "./packedDestination";

const enc = new TextEncoder();
const dec = new TextDecoder();

function makeMemoryFolder() {
  const files = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const reads: string[] = [];
  const port: FolderSyncPort = {
    label: "/mem-backup",
    readFile: async (p) => {
      reads.push(p);
      return files.get(p) ?? null;
    },
    writeFile: async (p, b) => {
      writes.push(p);
      files.set(p, b);
    },
    removeFile: async (p) => {
      files.delete(p);
    },
    listFiles: async () => [...files.keys()].sort(),
  };
  return { files, writes, reads, port };
}

describe("PackedDestination (3 archivos empaquetados)", () => {
  it("empaqueta notas/BD en el paquete de datos y adjuntos en el de adjuntos dejando solo 3 archivos en la carpeta", async () => {
    const mem = makeMemoryFolder();
    const dest = new PackedDestination(new LocalFolderDestination(mem.port));

    const snapshot = new Map<string, Uint8Array>([
      ["app/workspaces.json", enc.encode('{"version":3,"workspaces":[{"id":"ws1","name":"Estudio"}]}')],
      ["workspaces/ws1/workspace.json", enc.encode('{"id":"ws1"}')],
      ["workspaces/ws1/data/p1.json", enc.encode('{"id":"p1","title":"Redes"}')],
      ["workspaces/ws1/assets/img1.png", new Uint8Array([137, 80, 78, 71, 1, 2, 3])],
    ]);

    const res = await syncWithDestination(dest, snapshot, 1000);
    expect(res.status).toBe("success");

    // En disco solo existen 3 archivos: backup-manifest.json, paquete de datos y paquete de adjuntos
    expect([...mem.files.keys()].sort()).toEqual([ASSETS_BUNDLE_NAME, MANIFEST_PATH, DATA_BUNDLE_NAME].sort());

    // downloadAll reconstruye exactamente las 4 rutas lógicas
    const all = await dest.downloadAll();
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    expect([...all.value.keys()].sort()).toEqual([...snapshot.keys()].sort());
    expect(dec.decode(all.value.get("workspaces/ws1/data/p1.json"))).toBe('{"id":"p1","title":"Redes"}');
    expect([...all.value.get("workspaces/ws1/assets/img1.png")!]).toEqual([137, 80, 78, 71, 1, 2, 3]);
  });

  it("sin adjuntos solo crea 2 archivos y al editar una nota no re-sube ni descarga el paquete de adjuntos", async () => {
    const mem = makeMemoryFolder();
    const dest = new PackedDestination(new LocalFolderDestination(mem.port));

    // Primero sin adjuntos -> solo 2 archivos
    const s1 = new Map<string, Uint8Array>([
      ["app/workspaces.json", enc.encode('{"version":3,"workspaces":[]}')],
      ["workspaces/ws1/data/p1.json", enc.encode('{"id":"p1","v":1}')],
    ]);
    await syncWithDestination(dest, s1, 1000);
    expect([...mem.files.keys()].sort()).toEqual([MANIFEST_PATH, DATA_BUNDLE_NAME].sort());

    // Agregamos un adjunto -> aparecen 3 archivos
    const s2 = new Map(s1);
    s2.set("workspaces/ws1/assets/a1.bin", new Uint8Array([9, 8, 7]));
    await syncWithDestination(dest, s2, 2000);
    expect([...mem.files.keys()].sort()).toEqual([ASSETS_BUNDLE_NAME, MANIFEST_PATH, DATA_BUNDLE_NAME].sort());

    // Editamos solo la nota -> solo se escribe el paquete de datos y backup-manifest.json (NO el de adjuntos)
    mem.writes.length = 0;
    const s3 = new Map(s2);
    s3.set("workspaces/ws1/data/p1.json", enc.encode('{"id":"p1","v":2}'));
    await syncWithDestination(dest, s3, 3000);
    expect(mem.writes.sort()).toEqual([MANIFEST_PATH, DATA_BUNDLE_NAME].sort());

    // Un cliente nuevo que solo pide una página solo lee el paquete de datos (NO el de adjuntos)
    const destB = new PackedDestination(new LocalFolderDestination(mem.port));
    const m = await destB.readManifest();
    expect(m.ok && m.value !== null).toBe(true);
    mem.reads.length = 0;
    const dl = await destB.downloadFiles(["workspaces/ws1/data/p1.json"], { manifest: m.ok && m.value ? m.value : undefined });
    expect(dl.ok).toBe(true);
    if (!dl.ok) return;
    expect(dec.decode(dl.value.get("workspaces/ws1/data/p1.json"))).toBe('{"id":"p1","v":2}');
    expect(mem.reads).toEqual([DATA_BUNDLE_NAME]);
  });

  it("migra automáticamente un respaldo antiguo de archivos sueltos a paquetes y limpia los sueltos", async () => {
    const mem = makeMemoryFolder();
    const rawDest = new LocalFolderDestination(mem.port);

    // Creamos respaldo legacy con archivos sueltos
    const legacyFiles = new Map<string, Uint8Array>([
      ["app/workspaces.json", enc.encode('{"version":3,"workspaces":[]}')],
      ["workspaces/ws1/data/p1.json", enc.encode('{"id":"p1","v":1}')],
    ]);
    await syncWithDestination(rawDest, legacyFiles, 1000);
    expect(mem.files.has("workspaces/ws1/data/p1.json")).toBe(true);

    // PackedDestination lee el respaldo legacy sin problemas
    const packed = new PackedDestination(rawDest);
    const readOld = await packed.downloadAll();
    expect(readOld.ok).toBe(true);
    if (readOld.ok) {
      expect(dec.decode(readOld.value.get("workspaces/ws1/data/p1.json"))).toBe('{"id":"p1","v":1}');
    }

    // Al escribir un cambio, migra a paquete de datos + backup-manifest.json y elimina los archivos sueltos
    const updated = new Map(legacyFiles);
    updated.set("workspaces/ws1/data/p2.json", enc.encode('{"id":"p2","v":1}'));
    const res = await syncWithDestination(packed, updated, 2000);
    expect(res.status).toBe("success");
    expect([...mem.files.keys()].sort()).toEqual([MANIFEST_PATH, DATA_BUNDLE_NAME].sort());

    const after = await packed.downloadAll();
    expect(after.ok).toBe(true);
    if (after.ok) {
      expect([...after.value.keys()].sort()).toEqual([
        "app/workspaces.json",
        "workspaces/ws1/data/p1.json",
        "workspaces/ws1/data/p2.json",
      ]);
    }
  });
});
