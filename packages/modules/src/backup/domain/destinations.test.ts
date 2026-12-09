import { describe, it, expect } from "vitest";
import { syncWithDestination } from "./destination";
import { DropboxDestination } from "../application/destinations/dropboxDestination";
import { GoogleDriveDestination, ensureDriveBackupFolder, listDriveFolders } from "../application/destinations/googleDriveDestination";
import { LocalFolderDestination, type FolderSyncPort } from "../application/destinations/localFolderDestination";

const enc = new TextEncoder();

describe("BackupDestination implementations", () => {
  it("LocalFolderDestination escribe solo cambios, borra huérfanos y descarga todo", async () => {
    const disk = new Map<string, Uint8Array>();
    const writes: string[] = [];
    const port: FolderSyncPort = {
      label: "Mi Disco",
      readFile: async (p) => disk.get(p) ?? null,
      writeFile: async (p, b) => { writes.push(p); disk.set(p, b); },
      removeFile: async (p) => { disk.delete(p); },
      listFiles: async () => [...disk.keys()],
    };
    const dest = new LocalFolderDestination(port);

    const v1 = new Map([["app/workspaces.json", enc.encode("{}")], ["workspaces/1/a.md", enc.encode("v1")]]);
    const r1 = await syncWithDestination(dest, v1, 100);
    expect(r1.status).toBe("success");
    expect(writes).toEqual(["app/workspaces.json", "workspaces/1/a.md", "backup-manifest.json"]);

    writes.length = 0;
    const rUnchanged = await syncWithDestination(dest, v1, 200);
    expect(rUnchanged.status).toBe("unchanged");
    expect(writes).toEqual([]);

    const dl = await dest.downloadAll();
    expect(dl.ok).toBe(true);
    if (dl.ok) expect([...dl.value.keys()].sort()).toEqual(["app/workspaces.json", "workspaces/1/a.md"]);
  });

  it("GoogleDriveDestination usa PATCH sobre el mismo fileId sin crear duplicados", async () => {
    const files = new Map<string, { id: string; name: string; body: string }>();
    let seq = 0;
    const calls: string[] = [];

    const fetchMock = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
      const method = init?.method ?? "GET";
      const rawBody = typeof init?.body === "string" ? init.body : new TextDecoder().decode(init?.body ?? new Uint8Array());
      calls.push(`${method} ${url.split("?")[0]}`);
      if (method === "GET" && url.includes("/drive/v3/files?")) {
        const m = [...files.values()].find((f) => f.name === "backup-manifest.json");
        return { ok: true, status: 200, text: async () => "", json: async () => ({ files: m ? [{ id: m.id }] : [] }) };
      }
      if (url.includes("?alt=media")) {
        const id = url.split("/files/")[1]!.split("?")[0]!;
        const f = [...files.values()].find((x) => x.id === id);
        return { ok: !!f, status: f ? 200 : 404, text: async () => f?.body ?? "", json: async () => JSON.parse(f!.body) };
      }
      if (method === "POST" && url.includes("uploadType=multipart")) {
        const id = `gd-${++seq}`;
        const raw = rawBody;
        const name = raw.match(/"name":"([^"]+)"/)?.[1] ?? "unknown";
        const content = raw.split("\r\n\r\n")[2]?.split("\r\n--")[0] ?? "";
        files.set(id, { id, name, body: content });
        return { ok: true, status: 200, text: async () => "", json: async () => ({ id }) };
      }
      if (method === "PATCH") {
        const id = url.split("/files/")[1]!.split("?")[0]!;
        const f = files.get(id)!;
        f.body = rawBody;
        return { ok: true, status: 200, text: async () => "", json: async () => ({ id }) };
      }
      return { ok: true, status: 200, text: async () => "", json: async () => ({}) };
    };

    const drive = new GoogleDriveDestination({ fetch: fetchMock as never, getAccessToken: async () => "tok", folderId: "root" });
    await syncWithDestination(drive, new Map([["a.md", enc.encode("hola")]]), 100);
    const countAfterFirst = files.size;

    calls.length = 0;
    await syncWithDestination(drive, new Map([["a.md", enc.encode("hola-editado")]]), 200);
    expect(files.size).toBe(countAfterFirst); // cero archivos duplicados
    expect(calls.some((c) => c.startsWith("PATCH"))).toBe(true);
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });

  it("GoogleDriveDestination conserva bytes binarios (no UTF-8) al subir y descargar", async () => {
    const bin = new Uint8Array([0, 255, 254, 128, 200, 1, 2, 0xc3, 0x28]);
    const sent: Uint8Array[] = [];
    const fetchMock = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
      const method = init?.method ?? "GET";
      if (method === "POST" && url.includes("uploadType=multipart")) {
        sent.push(init!.body as Uint8Array);
        return { status: 200, text: async () => "", json: async () => ({ id: `gd-${sent.length}` }) };
      }
      if (url.includes("?alt=media")) {
        const buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
        return { status: 200, text: async () => "", json: async () => ({}), arrayBuffer: async () => buf };
      }
      return { status: 200, text: async () => "", json: async () => ({ files: [] }) };
    };
    const drive = new GoogleDriveDestination({ fetch: fetchMock as never, getAccessToken: async () => "tok", folderId: "root" });
    await syncWithDestination(drive, new Map([["img.bin", bin]]), 100);
    const body = sent[0]!;
    expect(body).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(body).includes(Buffer.from(bin))).toBe(true);

    const m = await drive.readManifest();
    expect(m.ok).toBe(true);
    const dl = await drive.downloadAll();
    expect(dl.ok).toBe(true);
  });

  it("DropboxDestination usa overwrite + mute y descarga archivos", async () => {
    const dbx = new Map<string, string>();
    const modes: string[] = [];

    const fetchMock = async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
      const arg = init?.headers?.["Dropbox-API-Arg"] ? JSON.parse(init.headers["Dropbox-API-Arg"]) : null;
      if (url.endsWith("/files/download")) {
        const body = dbx.get(arg.path);
        if (body === undefined) return { ok: false, status: 409, text: async () => "not_found", json: async () => ({}) };
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
      }
      if (url.endsWith("/files/upload")) {
        modes.push(`${arg.mode}:${String(arg.mute)}`);
        dbx.set(arg.path, init?.body ?? "");
        return { ok: true, status: 200, text: async () => "", json: async () => ({}) };
      }
      return { ok: true, status: 200, text: async () => "", json: async () => ({}) };
    };

    const dest = new DropboxDestination({ fetch: fetchMock as never, getAccessToken: async () => "tok" });
    const r = await syncWithDestination(dest, new Map([["a.md", enc.encode("contenido")]]), 100);
    expect(r.status).toBe("success");
    expect(modes.every((m) => m === "overwrite:true")).toBe(true);

    const dl = await dest.downloadAll();
    expect(dl.ok).toBe(true);
    if (dl.ok) expect(new TextDecoder().decode(dl.value.get("a.md"))).toBe("contenido");
  });

  it("Google Drive: lista carpetas y crea la carpeta de respaldo si no existe", async () => {
    let created = false;
    const f = async (url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === "POST") {
        created = true;
        return { status: 200, headers: { get: () => null }, json: async () => ({ id: "f_new", name: "v-note-backup" }), text: async () => "" };
      }
      if (url.includes("pageSize=1")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ files: [] }), text: async () => "" };
      }
      return { status: 200, headers: { get: () => null }, json: async () => ({ files: [{ id: "f1", name: "Documentos" }] }), text: async () => "" };
    };
    const listed = await listDriveFolders(f as never, "tok");
    expect(listed).toEqual({ ok: true, value: [{ id: "f1", name: "Documentos" }] });
    const ensured = await ensureDriveBackupFolder(f as never, "tok");
    expect(created).toBe(true);
    expect(ensured).toEqual({ ok: true, value: { id: "f_new", name: "v-note-backup" } });
  });

  it("downloadFiles descarga solo las rutas pedidas en Drive, Carpeta local y Dropbox sin bajar el resto", async () => {
    // 1. LocalFolderDestination
    const disk = new Map<string, Uint8Array>();
    const localReads: string[] = [];
    const local = new LocalFolderDestination({
      label: "Local",
      readFile: async (p) => { localReads.push(p); return disk.get(p) ?? null; },
      writeFile: async (p, b) => { disk.set(p, b); },
      removeFile: async (p) => { disk.delete(p); },
      listFiles: async () => [...disk.keys()],
    });
    await syncWithDestination(local, new Map([["a.json", enc.encode("A")], ["b.json", enc.encode("B")]]), 10);
    localReads.length = 0;
    const localSub = await local.downloadFiles!(["b.json"]);
    expect(localSub.ok && new TextDecoder().decode(localSub.value.get("b.json"))).toBe("B");
    expect(localReads).toEqual(["b.json"]);

    // 2. GoogleDriveDestination
    const gFiles = new Map<string, { id: string; name: string; body: string }>();
    let seq = 0;
    const gMediaIds: string[] = [];
    const gFetch = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
      const method = init?.method ?? "GET";
      const rawBody = typeof init?.body === "string" ? init.body : new TextDecoder().decode(init?.body ?? new Uint8Array());
      if (method === "GET" && url.includes("/drive/v3/files?")) {
        const m = [...gFiles.values()].find((f) => f.name === "backup-manifest.json");
        return { ok: true, status: 200, text: async () => "", json: async () => ({ files: m ? [{ id: m.id }] : [] }) };
      }
      if (url.includes("?alt=media")) {
        const id = url.split("/files/")[1]!.split("?")[0]!;
        gMediaIds.push(id);
        const f = gFiles.get(id);
        return { ok: !!f, status: f ? 200 : 404, text: async () => f?.body ?? "", json: async () => JSON.parse(f!.body) };
      }
      if (method === "POST" && url.includes("uploadType=multipart")) {
        const id = `gd-${++seq}`;
        const name = rawBody.match(/"name":"([^"]+)"/)?.[1] ?? "unknown";
        const content = rawBody.split("\r\n\r\n")[2]?.split("\r\n--")[0] ?? "";
        gFiles.set(id, { id, name, body: content });
        return { ok: true, status: 200, text: async () => "", json: async () => ({ id }) };
      }
      return { ok: true, status: 200, text: async () => "", json: async () => ({}) };
    };
    const drive = new GoogleDriveDestination({ fetch: gFetch as never, getAccessToken: async () => "tok", folderId: "root" });
    const gSync = await syncWithDestination(drive, new Map([["p1.json", enc.encode("uno")], ["p2.json", enc.encode("dos")]]), 20);
    expect(gSync.status).toBe("success");
    if (gSync.status !== "success") return;
    gMediaIds.length = 0;
    const gSub = await drive.downloadFiles!(["p2.json"], { manifest: gSync.receipt.manifest });
    expect(gSub.ok && new TextDecoder().decode(gSub.value.get("p2.json"))).toBe("dos");
    // Con el manifiesto ya leído hace exactamente 1 descarga (solo p2.json, ni p1.json ni el manifiesto de nuevo)
    expect(gMediaIds).toHaveLength(1);

    // 3. DropboxDestination
    const dbx = new Map<string, string>();
    const dbxDownloads: string[] = [];
    const dFetch = async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
      const arg = init?.headers?.["Dropbox-API-Arg"] ? JSON.parse(init.headers["Dropbox-API-Arg"]) : null;
      if (url.endsWith("/files/download")) {
        dbxDownloads.push(arg.path);
        const body = dbx.get(arg.path);
        if (body === undefined) return { ok: false, status: 409, text: async () => "not_found", json: async () => ({}) };
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
      }
      if (url.endsWith("/files/upload")) {
        dbx.set(arg.path, init?.body ?? "");
        return { ok: true, status: 200, text: async () => "", json: async () => ({}) };
      }
      return { ok: true, status: 200, text: async () => "", json: async () => ({}) };
    };
    const dropbox = new DropboxDestination({ fetch: dFetch as never, getAccessToken: async () => "tok" });
    await syncWithDestination(dropbox, new Map([["x.json", enc.encode("X")], ["y.json", enc.encode("Y")]]), 30);
    dbxDownloads.length = 0;
    const dSub = await dropbox.downloadFiles!(["y.json"]);
    expect(dSub.ok && new TextDecoder().decode(dSub.value.get("y.json"))).toBe("Y");
    expect(dbxDownloads).toEqual(["/v-note-backup/y.json"]);
  });
});
