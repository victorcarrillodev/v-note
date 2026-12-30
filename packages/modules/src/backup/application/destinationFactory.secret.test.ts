import { describe, it, expect, vi } from "vitest";

// El secreto de la app llega por variables de entorno al compilar; aquí se simula con un brand fijo.
vi.mock("@vnote/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vnote/shared")>()),
  brand: { name: "x", appId: "x", updateRepo: "" },
  oauthDefaults: { "google-drive": "ID-APP", dropbox: "DBX-APP", github: "" },
  oauthSecrets: { "google-drive": "SECRETO-APP", dropbox: "", github: "" },
}));

import { createDestination, oauthClientSecretAccount } from "./destinationFactory";
import { MemoryKeychain, oauthSecrets } from "@vnote/shared";

const jsonRes = (status: number, body: unknown) => ({ status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });

async function refreshBody(clientId?: string, customSecret?: string): Promise<string> {
  const keychain = new MemoryKeychain();
  await keychain.set("oauth:google-drive", "REFRESH");
  if (customSecret) await keychain.set(oauthClientSecretAccount("google-drive"), customSecret);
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
  it("con el Client ID y secreto de la app presentes, ignora un secreto viejo del llavero", async () => {
    const body = await refreshBody(undefined, "SECRETO-VIEJO");
    expect(body).toContain("client_secret=SECRETO-APP");
    expect(body).not.toContain("SECRETO-VIEJO");
  });
  it("sin secreto integrado, usa el secreto guardado en el llavero incluso con el Client ID por defecto", async () => {
    const mutable = oauthSecrets as unknown as Record<string, string>;
    const prev = mutable["google-drive"];
    mutable["google-drive"] = "";
    try {
      const body = await refreshBody(undefined, "SECRETO-LLAVERO");
      expect(body).toContain("client_secret=SECRETO-LLAVERO");
      expect(body).toContain("client_id=ID-APP");
    } finally {
      mutable["google-drive"] = prev ?? "";
    }
  });
  it("con un Client ID propio no envía el secreto de la app, pero sí usa el secreto propio si existe", async () => {
    const bodyWithout = await refreshBody("ID-MIO");
    expect(bodyWithout).not.toContain("client_secret");
    expect(bodyWithout).toContain("client_id=ID-MIO");

    const bodyWith = await refreshBody("ID-MIO", "SECRETO-MIO");
    expect(bodyWith).toContain("client_secret=SECRETO-MIO");
    expect(bodyWith).toContain("client_id=ID-MIO");
  });
});
