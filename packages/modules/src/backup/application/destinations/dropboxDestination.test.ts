import { describe, it, expect } from "vitest";
import { syncWithDestination } from "../../domain/destination";
import { DropboxDestination } from "./dropboxDestination";

const enc = new TextEncoder();
const dec = new TextDecoder();

function makeFakeDropbox() {
  const store = new Map<string, { body: string; rev: string }>();
  const downloadPaths: string[] = [];
  const uploadArgs: { path: string; mode: unknown }[] = [];
  let revSeq = 0;
  let forceNextUploadStatus: { status: number; body: string } | null = null;

  const fetch = async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
    const arg = init?.headers?.["Dropbox-API-Arg"] ? JSON.parse(init.headers["Dropbox-API-Arg"]) : null;

    if (url.endsWith("/files/download")) {
      downloadPaths.push(arg.path);
      const entry = store.get(arg.path);
      if (!entry) {
        return {
          status: 409,
          headers: { get: () => null },
          text: async () => "path/not_found",
          json: async () => ({}),
        };
      }
      return {
        status: 200,
        headers: { get: (n: string) => (n.toLowerCase() === "dropbox-api-result" ? JSON.stringify({ rev: entry.rev }) : null) },
        text: async () => entry.body,
        json: async () => JSON.parse(entry.body),
      };
    }

    if (url.endsWith("/files/upload")) {
      uploadArgs.push({ path: arg.path, mode: arg.mode });
      if (forceNextUploadStatus) {
        const f = forceNextUploadStatus;
        forceNextUploadStatus = null;
        return { status: f.status, headers: { get: () => null }, text: async () => f.body, json: async () => ({}) };
      }
      const existing = store.get(arg.path);
      if (arg.mode === "add" && existing) {
        return {
          status: 409,
          headers: { get: () => null },
          text: async () => JSON.stringify({ error_summary: "path/conflict/file/.." }),
          json: async () => ({}),
        };
      }
      if (typeof arg.mode === "object" && arg.mode?.[".tag"] === "update") {
        if (!existing || existing.rev !== arg.mode.update) {
          return {
            status: 409,
            headers: { get: () => null },
            text: async () => JSON.stringify({ error_summary: "path/conflict/file/.." }),
            json: async () => ({}),
          };
        }
      }
      const nextRev = `015a000000000${++revSeq}`;
      store.set(arg.path, { body: String(init?.body ?? ""), rev: nextRev });
      return {
        status: 200,
        headers: { get: (n: string) => (n.toLowerCase() === "dropbox-api-result" ? JSON.stringify({ rev: nextRev }) : null) },
        text: async () => "",
        json: async () => ({ rev: nextRev }),
      };
    }

    return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
  };

  return {
    fetch: fetch as never,
    store,
    downloadPaths,
    uploadArgs,
    failNextUpload(status: number, body: string) {
      forceNextUploadStatus = { status, body };
    },
  };
}

describe("DropboxDestination (T-035, T-036)", () => {
  it("T-035: downloadFiles descarga únicamente las rutas solicitadas", async () => {
    const fake = makeFakeDropbox();
    const dest = new DropboxDestination({ fetch: fake.fetch, getAccessToken: async () => "tok" });

    await syncWithDestination(
      dest,
      new Map([
        ["a.md", enc.encode("alfa")],
        ["b.md", enc.encode("beta")],
        ["c.md", enc.encode("gamma")],
      ]),
      100,
    );

    fake.downloadPaths.length = 0;
    const res = await dest.downloadFiles(["a.md", "c.md"]);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);

    expect([...res.value.keys()].sort()).toEqual(["a.md", "c.md"]);
    expect(dec.decode(res.value.get("a.md"))).toBe("alfa");
    expect(dec.decode(res.value.get("c.md"))).toBe("gamma");
    expect(fake.downloadPaths).toEqual(["/v-note-backup/a.md", "/v-note-backup/c.md"]);
  });

  it("T-036: usa rev de Dropbox con expectedRevision y devuelve REF_CONFLICT ante revisión obsoleta o 409 conflict", async () => {
    const fake = makeFakeDropbox();
    const dest = new DropboxDestination({ fetch: fake.fetch, getAccessToken: async () => "tok" });

    const r1 = await syncWithDestination(dest, new Map([["a.md", enc.encode("v1")]]), 100);
    expect(r1.status).toBe("success");
    const m1 = await dest.readManifest();
    expect(m1.ok).toBe(true);
    if (!m1.ok || !m1.value) throw new Error("missing manifest");
    const rev1 = m1.value.revision!;
    expect(rev1).toBeTruthy();

    // Actualización válida usando rev1 -> usa mode: { ".tag": "update", update: rev1 }
    fake.uploadArgs.length = 0;
    const okUpdate = await dest.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("v2"), sha256: "s2", size: 2 }],
      remove: [],
      nextManifest: { version: 4, updatedAt: 200, files: { "a.md": { sha256: "s2", size: 2 } } },
      expectedRevision: rev1,
    });
    expect(okUpdate.ok).toBe(true);
    const manifestUpload = fake.uploadArgs.find((u) => u.path === "/v-note-backup/backup-manifest.json");
    expect(manifestUpload?.mode).toEqual({ ".tag": "update", update: rev1 });

    // Intento con rev1 ya obsoleta -> REF_CONFLICT (retryable: true)
    const stale = await dest.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("v3"), sha256: "s3", size: 2 }],
      remove: [],
      nextManifest: { version: 4, updatedAt: 300, files: { "a.md": { sha256: "s3", size: 2 } } },
      expectedRevision: rev1,
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.error.kind).toBe("REF_CONFLICT");
      expect(stale.error.retryable).toBe(true);
    }

    // Simula carrera justo al subir backup-manifest.json (409 path/conflict) -> REF_CONFLICT
    const m2 = await dest.readManifest();
    if (!m2.ok || !m2.value) throw new Error("missing manifest");
    fake.failNextUpload(409, JSON.stringify({ error_summary: "path/conflict/file/.." }));
    const race = await dest.applyChanges({
      put: [],
      remove: [],
      nextManifest: { version: 4, updatedAt: 400, files: m2.value.files },
      expectedRevision: m2.value.revision!,
    });
    expect(race.ok).toBe(false);
    if (!race.ok) {
      expect(race.error.kind).toBe("REF_CONFLICT");
      expect(race.error.retryable).toBe(true);
    }
  });

  it("T-036: error insufficient_space se mapea a QUOTA_EXCEEDED (no retryable)", async () => {
    const fake = makeFakeDropbox();
    const dest = new DropboxDestination({ fetch: fake.fetch, getAccessToken: async () => "tok" });
    fake.failNextUpload(409, JSON.stringify({ error_summary: "too_many_write_operations/insufficient_space/." }));

    const res = await dest.applyChanges({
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
});
