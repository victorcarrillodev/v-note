import { describe, it, expect } from "vitest";
import { createDestination, resolveOAuthClientId, resolveOAuthClientSecret } from "./destinationFactory";
import { MemoryKeychain } from "@vnote/shared";
import type { FolderSyncPort } from "./destinations/localFolderDestination";

const port: FolderSyncPort = { label: "x", readFile: async () => null, writeFile: async () => {}, removeFile: async () => {}, listFiles: async () => [] };
const deps = { fetch: (async () => ({ status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => "" })) as never, keychain: new MemoryKeychain(), folderPort: () => port };

describe("resolveOAuthClientId", () => {
  it("Google Drive usa el Client ID incluido en la app cuando no hay uno propio", () => {
    const def = resolveOAuthClientId("google-drive");
    expect(def).toMatch(/\.apps\.googleusercontent\.com$/); // independiente de VITE_GOOGLE_CLIENT_ID
    expect(resolveOAuthClientId("google-drive", "  ")).toBe(def);
  });
  it("el Client ID propio del usuario tiene prioridad", () => {
    expect(resolveOAuthClientId("google-drive", " mio ")).toBe("mio");
  });
  it("Dropbox y GitHub siguen sin valor por defecto", () => {
    expect(resolveOAuthClientId("dropbox")).toBe("");
    expect(resolveOAuthClientId("github")).toBe("");
  });
});

describe("resolveOAuthClientSecret", () => {
  const defaults = { "google-drive": "ID-APP", dropbox: "", github: "" } as const;
  const secrets = { "google-drive": "SECRETO-APP", dropbox: "", github: "" } as const;
  it("entrega el secreto de la app solo con el Client ID de la app", () => {
    expect(resolveOAuthClientSecret("google-drive", "ID-APP", secrets, defaults)).toBe("SECRETO-APP");
  });
  it("con un Client ID propio no usa el secreto de la app", () => {
    expect(resolveOAuthClientSecret("google-drive", "ID-MIO", secrets, defaults)).toBe("");
  });
  it("sin secreto configurado devuelve vacío", () => {
    expect(resolveOAuthClientSecret("google-drive", "ID-APP", { ...secrets, "google-drive": "" }, defaults)).toBe("");
    expect(resolveOAuthClientSecret("dropbox", "x", secrets, defaults)).toBe("");
  });
});

describe("createDestination", () => {
  it("crea el destino según la configuración", async () => {
    const l = await createDestination({ kind: "local-folder" }, deps);
    expect(l.ok && l.value.kind).toBe("local-folder");
    const gd = await createDestination({ kind: "google-drive", clientId: "c", folderId: "f" }, deps);
    expect(gd.ok && gd.value.kind).toBe("google-drive");
    const db = await createDestination({ kind: "dropbox", clientId: "c" }, deps);
    expect(db.ok && db.value.kind).toBe("dropbox");
  });
  it("GitHub exige token del llavero y falla con un error claro si falta", async () => {
    const miss = await createDestination({ kind: "github", owner: "o", repo: "r" }, deps);
    expect(miss.ok).toBe(false);
    await deps.keychain.set("github:backup", "ghp_x");
    const ok = await createDestination({ kind: "github", owner: "o", repo: "r" }, deps);
    expect(ok.ok && ok.value.kind).toBe("github");
  });
  it("rechaza configuraciones incompletas", async () => {
    expect((await createDestination({ kind: "dropbox", clientId: "" }, deps)).ok).toBe(false);
    expect((await createDestination({ kind: "google-drive", clientId: "", folderId: "f" }, deps)).ok).toBe(true);
    expect((await createDestination({ kind: "github", owner: "", repo: "r" }, deps)).ok).toBe(false);
  });
});
