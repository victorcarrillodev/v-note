import { describe, it, expect, vi } from "vitest";

// El secreto de la app llega por variables de entorno al compilar; aquí se simula con un brand fijo.
vi.mock("@vnote/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vnote/shared")>()),
  brand: { name: "x", appId: "x", updateRepo: "" },
  oauthDefaults: { "google-drive": "ID-APP", dropbox: "DBX-APP", github: "" },
  oauthSecrets: { "google-drive": "SECRETO-APP", dropbox: "", github: "" },
}));

import { createDestination } from "./destinationFactory";
import { MemoryKeychain } from "@vnote/shared";

const jsonRes = (status: number, body: unknown) => ({ status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });

async function refreshBody(clientId?: string): Promise<string> {
  const keychain = new MemoryKeychain();
  await keychain.set("oauth:google-drive", "REFRESH");
  const bodies: string[] = [];
  const fetch = (async (url: string, init?: { body?: string }) => {
    if (url.includes("oauth2.googleapis.com")) {
      bodies.push(String(init?.body));
      return jsonRes(200, { access_token: "A", expires_in: 3600 });
    }
    return jsonRes(200, { files: [] });
  }) as never;
  const r = await createDestination(
    { kind: "google-drive", ...(clientId ? { clientId } : {}), folderId: "f" },
    { fetch, keychain, folderPort: () => null },
  );
  expect(r.ok).toBe(true);
  if (r.ok) await r.value.checkConnection();
  expect(bodies).toHaveLength(1);
  return bodies[0]!;
}

describe("createDestination: client_secret de la app", () => {
  it("con el Client ID de la app, la renovación del token envía client_secret", async () => {
    const body = await refreshBody();
    expect(body).toContain("client_secret=SECRETO-APP");
    expect(body).toContain("client_id=ID-APP");
  });
  it("con un Client ID propio no envía el secreto de la app", async () => {
    const body = await refreshBody("ID-MIO");
    expect(body).not.toContain("client_secret");
    expect(body).toContain("client_id=ID-MIO");
  });
});
