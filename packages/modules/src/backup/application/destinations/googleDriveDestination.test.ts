import { describe, it, expect, vi } from "vitest";
import { syncWithDestination } from "../../domain/destination";
import { GoogleDriveDestination } from "./googleDriveDestination";
import { DATA_BUNDLE_NAME, PackedDestination } from "./packedDestination";

const enc = new TextEncoder();
const dec = new TextDecoder();

type DriveFile = { id: string; name: string; bytes: Uint8Array; revisions: { id: string; modifiedTime: string; bytes: Uint8Array }[] };

function makeFakeDrive() {
  const files = new Map<string, DriveFile>();
  const calls: string[] = [];
  let seq = 0;
  let revSeq = 0;
  let forceNextStatus: { match: RegExp; status: number; body: string } | null = null;
  const purgedRevisions = new Set<string>();

  const fetch = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url}`);

    if (forceNextStatus && forceNextStatus.match.test(`${method} ${url}`)) {
      const f = forceNextStatus;
      forceNextStatus = null;
      return { status: f.status, headers: { get: () => null }, text: async () => f.body, json: async () => JSON.parse(f.body) };
    }

    if (method === "GET" && url.includes("/drive/v3/files?")) {
      const m = [...files.values()].find((f) => f.name === "backup-manifest.json");
      return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ files: m ? [{ id: m.id }] : [] }) };
    }

    const revDownload = url.match(/\/drive\/v3\/files\/([^/]+)\/revisions\/([^?]+)\?alt=media/);
    if (method === "GET" && revDownload) {
      const file = files.get(decodeURIComponent(revDownload[1]!));
      const revId = decodeURIComponent(revDownload[2]!);
      if (purgedRevisions.has(revId)) {
        return { status: 410, headers: { get: () => null }, text: async () => "Revision purged", json: async () => ({}) };
      }
      const rev = file?.revisions.find((r) => r.id === revId);
      if (!rev) return { status: 404, headers: { get: () => null }, text: async () => "Not Found", json: async () => ({}) };
      const buf = rev.bytes.buffer.slice(rev.bytes.byteOffset, rev.bytes.byteOffset + rev.bytes.byteLength);
      return { status: 200, headers: { get: () => null }, text: async () => dec.decode(rev.bytes), json: async () => JSON.parse(dec.decode(rev.bytes)), arrayBuffer: async () => buf };
    }

    const revList = url.match(/\/drive\/v3\/files\/([^/]+)\/revisions\b/);
    if (method === "GET" && revList) {
      const file = files.get(decodeURIComponent(revList[1]!));
      if (!file) return { status: 404, headers: { get: () => null }, text: async () => "Not Found", json: async () => ({}) };
      return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ revisions: file.revisions.map((r) => ({ id: r.id, modifiedTime: r.modifiedTime })) }) };
    }

    if (method === "GET" && url.includes("?alt=media")) {
      const id = decodeURIComponent(url.split("/files/")[1]!.split("?")[0]!);
      const file = files.get(id);
      if (!file) return { status: 404, headers: { get: () => null }, text: async () => "Not Found", json: async () => ({}) };
      const buf = file.bytes.buffer.slice(file.bytes.byteOffset, file.bytes.byteOffset + file.bytes.byteLength);
      return { status: 200, headers: { get: () => null }, text: async () => dec.decode(file.bytes), json: async () => JSON.parse(dec.decode(file.bytes)), arrayBuffer: async () => buf };
    }

    if (method === "POST" && url.includes("uploadType=multipart")) {
      const id = `gd-${++seq}`;
      const rawBytes = init?.body instanceof Uint8Array ? init.body : enc.encode(String(init?.body ?? ""));
      const rawText = dec.decode(rawBytes);
      const name = rawText.match(/"name":"([^"]+)"/)?.[1] ?? "unknown";
      const marker = enc.encode("\r\n\r\n");
      const firstEnd = indexOfBytes(rawBytes, marker, 0);
      const secondEnd = indexOfBytes(rawBytes, marker, firstEnd + 4);
      const tailMarker = enc.encode("\r\n--vnote_drive_boundary--");
      const endPos = indexOfBytes(rawBytes, tailMarker, secondEnd + 4);
      const bodyBytes = rawBytes.slice(secondEnd + 4, endPos);
      const revId = `rev-${++revSeq}`;
      files.set(id, {
        id,
        name,
        bytes: bodyBytes,
        revisions: [{ id: revId, modifiedTime: `2026-01-0${revSeq}T12:00:00.000Z`, bytes: bodyBytes }],
      });
      return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ id }) };
    }

    if (method === "PATCH") {
      const id = decodeURIComponent(url.split("/files/")[1]!.split("?")[0]!);
      const file = files.get(id)!;
      const bodyBytes = init?.body instanceof Uint8Array ? init.body : enc.encode(String(init?.body ?? ""));
      const revId = `rev-${++revSeq}`;
      file.bytes = bodyBytes;
      file.revisions.push({ id: revId, modifiedTime: `2026-01-0${revSeq}T12:00:00.000Z`, bytes: bodyBytes });
      return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ id }) };
    }

    return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
  };

  return {
    fetch: fetch as never,
    files,
    calls,
    purgedRevisions,
    failNext(match: RegExp, status: number, body: string) {
      forceNextStatus = { match, status, body };
    },
  };
}

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array, from: number): number {
  for (let i = from; i <= haystack.length - needle.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

describe("GoogleDriveDestination (T-032, T-033, T-034)", () => {
  it("T-032: downloadFiles descarga solo las rutas solicitadas usando su remoteId", async () => {
    const fake = makeFakeDrive();
    const drive = new GoogleDriveDestination({ fetch: fake.fetch, getAccessToken: async () => "tok", folderId: "folder-1" });

    await syncWithDestination(
      drive,
      new Map([
        ["a.md", enc.encode("alfa")],
        ["b.md", enc.encode("beta")],
        ["c.md", enc.encode("gamma")],
      ]),
      100,
    );

    fake.calls.length = 0;
    const res = await drive.downloadFiles(["a.md", "c.md"]);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);

    expect([...res.value.keys()].sort()).toEqual(["a.md", "c.md"]);
    expect(dec.decode(res.value.get("a.md"))).toBe("alfa");
    expect(dec.decode(res.value.get("c.md"))).toBe("gamma");

    // 1 lectura del manifiesto + 2 descargas alt=media (no descarga b.md)
    const mediaDownloads = fake.calls.filter((c) => c.includes("?alt=media"));
    expect(mediaDownloads).toHaveLength(3);
  });

  it("T-033: applyChanges rechaza con REF_CONFLICT si expectedRevision no coincide con el manifiesto remoto sin escribir", async () => {
    const fake = makeFakeDrive();
    const drive = new GoogleDriveDestination({ fetch: fake.fetch, getAccessToken: async () => "tok", folderId: "folder-1" });

    await drive.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("uno"), sha256: "s1", size: 3 }],
      remove: [],
      nextManifest: { version: 4, revision: "rev-remote-2", updatedAt: 100, files: { "a.md": { sha256: "s1", size: 3 } } },
    });

    fake.calls.length = 0;
    const res = await drive.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("dos"), sha256: "s2", size: 3 }],
      remove: [],
      nextManifest: { version: 4, revision: "rev-local-3", updatedAt: 200, files: { "a.md": { sha256: "s2", size: 3 } } },
      expectedRevision: "rev-stale-1",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("REF_CONFLICT");
      expect(res.error.retryable).toBe(true);
    }
    expect(fake.calls.some((c) => c.startsWith("POST") || c.startsWith("PATCH"))).toBe(false);
  });

  it("T-033: HTTP 403 con storageQuotaExceeded se mapea a QUOTA_EXCEEDED (no retryable)", async () => {
    const fake = makeFakeDrive();
    const drive = new GoogleDriveDestination({ fetch: fake.fetch, getAccessToken: async () => "tok", folderId: "folder-1" });
    fake.failNext(/POST .*uploadType=multipart/, 403, JSON.stringify({ error: { errors: [{ reason: "storageQuotaExceeded" }] } }));

    const res = await drive.applyChanges({
      put: [{ path: "grande.bin", bytes: enc.encode("123"), sha256: "s", size: 3 }],
      remove: [],
      nextManifest: { version: 4, updatedAt: 100, files: { "grande.bin": { sha256: "s", size: 3 } } },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("QUOTA_EXCEEDED");
      expect(res.error.retryable).toBe(false);
    }
  });

  it("T-034: listRevisions y downloadRevision funcionan y degradan limpiamente ante revisiones purgables (410/404)", async () => {
    const fake = makeFakeDrive();
    const drive = new GoogleDriveDestination({ fetch: fake.fetch, getAccessToken: async () => "tok", folderId: "folder-1" });

    await syncWithDestination(drive, new Map([["a.md", enc.encode("v1")]]), 100);
    await syncWithDestination(drive, new Map([["a.md", enc.encode("v2")]]), 200);

    const revs = await drive.listRevisions({ limit: 10 });
    expect(revs.ok).toBe(true);
    if (!revs.ok) throw new Error(revs.error.message);
    expect(revs.value.length).toBe(2);

    const firstRev = revs.value[0]!;
    const dlOld = await drive.downloadRevision(firstRev.id);
    expect(dlOld.ok).toBe(true);
    if (!dlOld.ok) throw new Error(dlOld.error.message);
    expect(dec.decode(dlOld.value.get("a.md"))).toBe("v2");

    fake.purgedRevisions.add(firstRev.id);
    const purged = await drive.downloadRevision(firstRev.id);
    expect(purged.ok).toBe(false);
    if (!purged.ok) {
      expect(purged.error.kind).toBe("INVALID");
      expect(purged.error.retryable).toBe(false);
    }
  });

  it("no entra en loop REF_CONFLICT ante un manifiesto v3 previo sin revision y actualiza el paquete in-place", async () => {
    const fake = makeFakeDrive();
    const rawDrive = new GoogleDriveDestination({ fetch: fake.fetch, getAccessToken: async () => "tok", folderId: "folder-1" });

    // Simula un respaldo v3 existente en Drive sin campo `revision`
    await syncWithDestination(rawDrive, new Map([["app/workspaces.json", enc.encode('{"version":3,"workspaces":[]}')]]), 100);

    const packed = new PackedDestination(rawDrive);
    const m1 = await packed.readManifest();
    expect(m1.ok && m1.value !== null).toBe(true);
    if (!m1.ok || !m1.value) throw new Error("missing manifest");
    expect(m1.value.revision).toBeTruthy();

    // Primera escritura empaquetada usando expectedRevision leída
    const w1 = await packed.applyChanges({
      put: [{ path: "workspaces/ws1/data/p1.json", bytes: enc.encode('{"v":1}'), sha256: "s1", size: 7 }],
      remove: [],
      nextManifest: {
        version: 4,
        updatedAt: 200,
        files: {
          "app/workspaces.json": { sha256: "w1", size: 29 },
          "workspaces/ws1/data/p1.json": { sha256: "s1", size: 7 },
        },
      },
      expectedRevision: m1.value.revision!,
    });
    expect(w1.ok).toBe(true);
    if (!w1.ok) throw new Error(w1.error.message);
    expect(w1.value.manifest.revision).toBeTruthy();
    expect(w1.value.manifest.revision).not.toBe(m1.value.revision);

    // Segunda escritura consecutiva usando la nueva revision -> actualiza el paquete con PATCH in-place (sin duplicados)
    const w2 = await packed.applyChanges({
      put: [{ path: "workspaces/ws1/data/p1.json", bytes: enc.encode('{"v":2}'), sha256: "s2", size: 7 }],
      remove: [],
      nextManifest: {
        version: 4,
        updatedAt: 300,
        files: {
          "app/workspaces.json": { sha256: "w1", size: 29 },
          "workspaces/ws1/data/p1.json": { sha256: "s2", size: 7 },
        },
      },
      expectedRevision: w1.value.manifest.revision!,
    });
    expect(w2.ok).toBe(true);

    // Solo debe existir un archivo de datos empaquetado en Drive (actualizado por PATCH, nunca duplicado)
    const dataFilesInDrive = [...fake.files.values()].filter((f) => f.name === DATA_BUNDLE_NAME);
    expect(dataFilesInDrive).toHaveLength(1);
  });

  it("renueva el token y reintenta una vez ante HTTP 401 antes de fallar con AUTH", async () => {
    const fake = makeFakeDrive();
    fake.failNext(/drive\/v3\/files\/folder-1/, 401, "invalid_token");
    const getAccessToken = vi.fn(async (force?: boolean) => (force ? "fresh-tok" : "stale-tok"));
    const drive = new GoogleDriveDestination({ fetch: fake.fetch, getAccessToken, folderId: "folder-1" });

    const res = await drive.checkConnection();
    expect(res.ok).toBe(true);
    expect(getAccessToken).toHaveBeenCalledWith(true);
  });

  it("renueva el token ante 401 en ensureDriveBackupFolder (root), DELETE y listRevisions", async () => {
    const calls: string[] = [];
    let folderAttempts = 0;
    let deleteAttempts = 0;
    let revAttempts = 0;
    const fakeFetch = async (url: string, init?: { method?: string }) => {
      const method = init?.method ?? "GET";
      calls.push(`${method} ${url}`);
      if (method === "GET" && url.includes("application%2Fvnd.google-apps.folder")) {
        folderAttempts++;
        if (folderAttempts === 1) return { status: 401, headers: { get: () => null }, text: async () => "expired", json: async () => ({}) };
        return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ files: [{ id: "auto-folder", name: "v-note-backup" }] }) };
      }
      if (method === "GET" && url.includes("name%3D'backup-manifest.json'")) {
        return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ files: [{ id: "mid-1" }] }) };
      }
      if (method === "GET" && url.includes("/files/mid-1?alt=media")) {
        const body = JSON.stringify({ version: 4, revision: "r1", updatedAt: 100, files: { "old.md": { sha256: "s", size: 1, remoteId: "rid-old" } } });
        return { status: 200, headers: { get: () => null }, text: async () => body, json: async () => JSON.parse(body) };
      }
      if (method === "DELETE" && url.includes("/files/rid-old")) {
        deleteAttempts++;
        if (deleteAttempts === 1) return { status: 401, headers: { get: () => null }, text: async () => "expired", json: async () => ({}) };
        return { status: 204, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
      }
      if (method === "PATCH" && url.includes("uploadType=media")) {
        return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ id: "mid-1" }) };
      }
      if (method === "GET" && url.includes("/files/mid-1/revisions")) {
        revAttempts++;
        if (revAttempts === 1) return { status: 401, headers: { get: () => null }, text: async () => "expired", json: async () => ({}) };
        return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({ revisions: [{ id: "rv1", modifiedTime: "2026-01-01T00:00:00.000Z" }] }) };
      }
      return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
    };
    const getAccessToken = vi.fn(async (force?: boolean) => (force ? "fresh-tok" : "stale-tok"));
    const drive = new GoogleDriveDestination({ fetch: fakeFetch as never, getAccessToken, folderId: "root" });

    const manifest = await drive.readManifest();
    expect(manifest.ok).toBe(true);
    expect(folderAttempts).toBe(2);

    const applied = await drive.applyChanges({
      put: [],
      remove: ["old.md"],
      nextManifest: { version: 4, revision: "r2", updatedAt: 200, files: {} },
    });
    expect(applied.ok).toBe(true);
    expect(deleteAttempts).toBe(2);

    const revs = await drive.listRevisions();
    expect(revs.ok).toBe(true);
    expect(revAttempts).toBe(2);
    expect(getAccessToken).toHaveBeenCalledWith(true);
  });
});
