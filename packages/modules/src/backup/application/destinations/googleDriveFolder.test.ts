import { describe, expect, it } from "vitest";
import { GoogleDriveDestination } from "./googleDriveDestination";

const res = (body: unknown, status = 200) => ({ status, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body });

describe("carpeta de Google Drive", () => {
  it("sin carpeta elegida, sube dentro de «v-note-backup» y no a la raíz", async () => {
    const uploads: string[] = [];
    const fetch = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
      if (url.includes("uploadType=multipart")) { uploads.push(new TextDecoder().decode(init!.body as Uint8Array)); return res({ id: "f1" }); }
      if (url.includes("/drive/v3/files?") && url.includes("folder")) return res({ files: [{ id: "carpeta-1", name: "v-note-backup" }] });
      return res({ files: [] });
    };
    const d = new GoogleDriveDestination({ fetch: fetch as never, getAccessToken: async () => "t", folderId: "root" });
    const r = await d.applyChanges({ put: [], remove: [], nextManifest: { version: 1, files: {} } as never });
    expect(r.ok).toBe(true);
    expect(uploads[0]).toContain('"parents":["carpeta-1"]');
    expect(uploads[0]).not.toContain('"root"');
  });
});
