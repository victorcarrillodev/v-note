import { describe, it, expect } from "vitest";
import { MemoryKeychain } from "@vnote/shared";
import { syncWithDestination } from "../../domain/destination";
import { isEncrypted } from "../../domain/crypto";
import { BACKUP_PASSWORD_ACCOUNT, createDestination } from "../destinationFactory";
import { EncryptedDestination } from "./encryptedDestination";
import { LocalFolderDestination, type FolderSyncPort } from "./localFolderDestination";
import { ASSETS_BUNDLE_NAME, DATA_BUNDLE_NAME, PackedDestination } from "./packedDestination";

const enc = new TextEncoder();

function memoryFolder() {
  const files = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const port: FolderSyncPort = {
    label: "/mem",
    readFile: async (p) => files.get(p) ?? null,
    writeFile: async (p, b) => { writes.push(p); files.set(p, b); },
    removeFile: async (p) => { files.delete(p); },
    listFiles: async () => [...files.keys()].sort(),
  };
  return { files, writes, port };
}

const open = (port: FolderSyncPort, pw: string | null, encrypt = true) => new PackedDestination(new EncryptedDestination(new LocalFolderDestination(port), pw, encrypt));
const snapshot = () => new Map<string, Uint8Array>([
  ["workspaces/ws1/data/p1.json", enc.encode('{"title":"Secreto de redes"}')],
  ["workspaces/ws1/assets/a.png", new Uint8Array([137, 80, 78, 71, 9])],
]);

describe("respaldo cifrado (RF-16, RF-18)", () => {
  it("cifra cada paquete y otra sesión lo lee con la contraseña", async () => {
    const mem = memoryFolder();
    expect((await syncWithDestination(open(mem.port, "pw"), snapshot(), 1)).status).toBe("success");
    for (const name of [DATA_BUNDLE_NAME, ASSETS_BUNDLE_NAME]) expect(isEncrypted(mem.files.get(name)!)).toBe(true);
    const all = await open(mem.port, "pw").downloadAll();
    expect(all.ok && new TextDecoder().decode(all.value.get("workspaces/ws1/data/p1.json"))).toBe('{"title":"Secreto de redes"}');
  });

  it("sigue siendo incremental: sin cambios no escribe y una nota cambiada no reescribe los adjuntos", async () => {
    const mem = memoryFolder();
    const first = await syncWithDestination(open(mem.port, "pw"), snapshot(), 1);
    expect(first.status).toBe("success");
    const assetsBefore = mem.files.get(ASSETS_BUNDLE_NAME);
    const dataBefore = mem.files.get(DATA_BUNDLE_NAME);
    mem.writes.length = 0;

    expect((await syncWithDestination(open(mem.port, "pw"), snapshot(), 2)).status).toBe("unchanged");
    expect(mem.writes).toEqual([]);

    const changed = snapshot();
    changed.set("workspaces/ws1/data/p1.json", enc.encode('{"title":"Otro"}'));
    // Sesión nueva (sin caché): reconstruye el paquete descifrando el anterior.
    expect((await syncWithDestination(open(mem.port, "pw"), changed, 3)).status).toBe("success");
    expect(mem.files.get(ASSETS_BUNDLE_NAME)).toBe(assetsBefore);
    expect(mem.files.get(DATA_BUNDLE_NAME)).not.toEqual(dataBefore);
  });

  it("con contraseña incorrecta avisa con error y no devuelve datos", async () => {
    const mem = memoryFolder();
    await syncWithDestination(open(mem.port, "pw"), snapshot(), 1);
    const all = await open(mem.port, "mala").downloadAll();
    expect(all.ok).toBe(false);
    if (!all.ok) expect(all.error.kind).toBe("AUTH");
  });

  it("la fábrica lee la contraseña del llavero y, sin ella, no respalda en claro (RF-17)", async () => {
    const mem = memoryFolder();
    const keychain = new MemoryKeychain();
    const deps = { fetch: async () => { throw new Error("sin red"); }, keychain, folderPort: () => mem.port };
    const missing = await createDestination({ kind: "local-folder" }, deps, { encrypted: true });
    expect(missing.ok).toBe(false);
    await keychain.set(BACKUP_PASSWORD_ACCOUNT, "pw");
    const dest = await createDestination({ kind: "local-folder" }, deps, { encrypted: true });
    expect(dest.ok).toBe(true);
    if (dest.ok) await syncWithDestination(dest.value, snapshot(), 1);
    expect(isEncrypted(mem.files.get(DATA_BUNDLE_NAME)!)).toBe(true);
  });

  it("restaurar un respaldo cifrado sin la contraseña en el llavero avisa con AUTH, sin datos que aplicar (RF-18)", async () => {
    const mem = memoryFolder();
    await syncWithDestination(open(mem.port, "pw"), snapshot(), 1);
    const deps = { fetch: async () => { throw new Error("sin red"); }, keychain: new MemoryKeychain(), folderPort: () => mem.port };
    const dest = await createDestination({ kind: "local-folder" }, deps);
    expect(dest.ok).toBe(true);
    const all = dest.ok ? await dest.value.downloadAll() : null;
    expect(all && !all.ok && all.error).toMatchObject({ kind: "AUTH", message: "Falta la contraseña del respaldo cifrado" });
  });

  it("al activar el cifrado reescribe cifrados también los paquetes sin cambios", async () => {
    const mem = memoryFolder();
    await syncWithDestination(new PackedDestination(new LocalFolderDestination(mem.port)), snapshot(), 1);
    expect(isEncrypted(mem.files.get(ASSETS_BUNDLE_NAME)!)).toBe(false);
    const changed = snapshot();
    changed.set("workspaces/ws1/data/p1.json", enc.encode('{"title":"Otro"}'));
    expect((await syncWithDestination(open(mem.port, "pw"), changed, 2)).status).toBe("success");
    for (const name of [DATA_BUNDLE_NAME, ASSETS_BUNDLE_NAME]) expect(isEncrypted(mem.files.get(name)!)).toBe(true);
  });

  it("al desactivarlo lee lo cifrado y lo reescribe en claro", async () => {
    const mem = memoryFolder();
    await syncWithDestination(open(mem.port, "pw"), snapshot(), 1);
    const changed = snapshot();
    changed.set("workspaces/ws1/data/p1.json", enc.encode('{"title":"Otro"}'));
    expect((await syncWithDestination(open(mem.port, "pw", false), changed, 2)).status).toBe("success");
    for (const name of [DATA_BUNDLE_NAME, ASSETS_BUNDLE_NAME]) expect(isEncrypted(mem.files.get(name)!)).toBe(false);
    const all = await new PackedDestination(new LocalFolderDestination(mem.port)).downloadAll();
    expect(all.ok && all.value.size).toBe(2);
  });

  it("si el llavero falla, la fábrica devuelve un error controlado", async () => {
    const keychain = new MemoryKeychain();
    keychain.get = async () => { throw new Error("bloqueado"); };
    const deps = { fetch: async () => { throw new Error("sin red"); }, keychain, folderPort: () => memoryFolder().port };
    const res = await createDestination({ kind: "local-folder" }, deps, { encrypted: true });
    expect(!res.ok && res.error.kind).toBe("AUTH");
  });
});
