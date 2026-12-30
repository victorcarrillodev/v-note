import { describe, it, expect } from "vitest";
import { FakeClock, MemoryKeychain, ok } from "@vnote/shared";
import { MemoryAssetStore, PageService, PagesRepo } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { connectOAuth, OAuthTokenStore } from "./oauthPkce";
import { ensureDriveBackupFolder, GoogleDriveDestination } from "./destinations/googleDriveDestination";
import { PackedDestination } from "./destinations/packedDestination";
import { EncryptedDestination } from "./destinations/encryptedDestination";
import { AppBackupService } from "./appBackupService";
import { applyRemoteSync } from "./applyRemoteSync";
import { UnifiedBackupController } from "./unifiedBackupController";
import { MemorySyncStateStore } from "./testSupport/memorySyncStateStore";
import { oauthClientSecretAccount } from "./destinationFactory";

const enc = new TextEncoder();
const dec = new TextDecoder();

type DriveItem = {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  bytes: Uint8Array;
  revisions: { id: string; modifiedTime: string; bytes: Uint8Array }[];
};

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array, from = 0): number {
  for (let i = from; i <= haystack.length - needle.length; i++) {
    let found = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) { found = false; break; }
    }
    if (found) return i;
  }
  return -1;
}

/** Simula de forma fiel los endpoints de Google OAuth2 y Google Drive v3 usados por la aplicación. */
function createFakeGoogleServer(opts: { expectedClientId: string; expectedClientSecret: string }) {
  const items = new Map<string, DriveItem>();
  const validAccessTokens = new Set<string>();
  const validRefreshTokens = new Map<string, { codeVerifier?: string }>();
  const issuedCodes = new Map<string, { challenge?: string; redirectUri: string }>();
  const log: { method: string; url: string; status: number }[] = [];
  let seq = 0;
  let revSeq = 0;
  let tokenSeq = 0;
  let expireNextDriveRequest = false;

  const json = (status: number, body: unknown) => ({
    status,
    headers: { get: (k: string) => (k.toLowerCase() === "content-type" ? "application/json" : null) },
    text: async () => JSON.stringify(body),
    json: async () => body,
  });

  const requireAuth = (headers?: Record<string, string>) => {
    const auth = headers?.Authorization ?? headers?.authorization ?? "";
    const tok = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!tok || !validAccessTokens.has(tok) || expireNextDriveRequest) {
      if (expireNextDriveRequest) expireNextDriveRequest = false;
      return false;
    }
    return true;
  };

  const fetch = async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array }) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const record = (status: number) => log.push({ method, url, status });

    // OAuth2 token endpoint
    if (url === "https://oauth2.googleapis.com/token" && method === "POST") {
      const params = new URLSearchParams(String(init?.body ?? ""));
      const clientId = params.get("client_id");
      const clientSecret = params.get("client_secret");
      if (!clientSecret) {
        record(400);
        return json(400, { error: "invalid_request", error_description: "client_secret is missing." });
      }
      if (clientId !== opts.expectedClientId || clientSecret !== opts.expectedClientSecret) {
        record(401);
        return json(401, { error: "invalid_client", error_description: "The OAuth client was not found." });
      }
      const grant = params.get("grant_type");
      if (grant === "authorization_code") {
        const code = params.get("code") ?? "";
        const saved = issuedCodes.get(code);
        if (!saved) {
          record(400);
          return json(400, { error: "invalid_grant", error_description: "Bad Request" });
        }
        if (saved.redirectUri !== params.get("redirect_uri")) {
          record(400);
          return json(400, { error: "redirect_uri_mismatch" });
        }
        if (!params.get("code_verifier")) {
          record(400);
          return json(400, { error: "invalid_grant", error_description: "Missing code_verifier" });
        }
        issuedCodes.delete(code);
        const accessToken = `ya29.access-${++tokenSeq}`;
        const refreshToken = `1//refresh-${++tokenSeq}`;
        validAccessTokens.add(accessToken);
        validRefreshTokens.set(refreshToken, {});
        record(200);
        return json(200, { access_token: accessToken, refresh_token: refreshToken, expires_in: 3600 });
      }
      if (grant === "refresh_token") {
        const refresh = params.get("refresh_token") ?? "";
        if (!validRefreshTokens.has(refresh)) {
          record(400);
          return json(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
        }
        const accessToken = `ya29.access-${++tokenSeq}`;
        validAccessTokens.add(accessToken);
        record(200);
        return json(200, { access_token: accessToken, expires_in: 3600 });
      }
      record(400);
      return json(400, { error: "unsupported_grant_type" });
    }

    // Drive v3 endpoints
    if (!requireAuth(init?.headers)) {
      record(401);
      return json(401, { error: { code: 401, message: "Invalid Credentials" } });
    }

    if (url.startsWith("https://www.googleapis.com/drive/v3/about")) {
      record(200);
      return json(200, { user: { displayName: "Ada Lovelace", emailAddress: "ada@example.com" } });
    }

    const revMedia = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^/]+)\/revisions\/([^?]+)\?alt=media$/);
    if (method === "GET" && revMedia) {
      const item = items.get(decodeURIComponent(revMedia[1]!));
      const rev = item?.revisions.find((r) => r.id === decodeURIComponent(revMedia[2]!));
      if (!rev) { record(404); return json(404, { error: { message: "Not Found" } }); }
      record(200);
      const buf = rev.bytes.buffer.slice(rev.bytes.byteOffset, rev.bytes.byteOffset + rev.bytes.byteLength);
      return { status: 200, headers: { get: () => null }, text: async () => dec.decode(rev.bytes), json: async () => JSON.parse(dec.decode(rev.bytes)), arrayBuffer: async () => buf };
    }

    const revList = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^/]+)\/revisions\?/);
    if (method === "GET" && revList) {
      const item = items.get(decodeURIComponent(revList[1]!));
      if (!item) { record(404); return json(404, { error: { message: "Not Found" } }); }
      record(200);
      return json(200, { revisions: item.revisions.map((r) => ({ id: r.id, modifiedTime: r.modifiedTime, size: String(r.bytes.byteLength) })) });
    }

    if (method === "GET" && url.startsWith("https://www.googleapis.com/drive/v3/files?")) {
      const q = new URL(url).searchParams.get("q") ?? "";
      const folderMatch = q.match(/mimeType='application\/vnd\.google-apps\.folder' and name='([^']+)'/);
      if (folderMatch) {
        const found = [...items.values()].filter((it) => !it.trashed && it.mimeType === "application/vnd.google-apps.folder" && it.name === folderMatch[1]);
        record(200);
        return json(200, { files: found.map((f) => ({ id: f.id, name: f.name })) });
      }
      const childMatch = q.match(/'([^']+)' in parents and name='([^']+)'/);
      if (childMatch) {
        const found = [...items.values()].filter((it) => !it.trashed && it.parents.includes(childMatch[1]!) && it.name === childMatch[2]);
        record(200);
        return json(200, { files: found.map((f) => ({ id: f.id, name: f.name })) });
      }
      record(200);
      return json(200, { files: [] });
    }

    if (method === "POST" && url.startsWith("https://www.googleapis.com/drive/v3/files?")) {
      const meta = JSON.parse(String(init?.body ?? "{}")) as { name: string; mimeType: string; parents?: string[] };
      const id = `gd-folder-${++seq}`;
      items.set(id, { id, name: meta.name, mimeType: meta.mimeType, parents: meta.parents ?? [], trashed: false, bytes: new Uint8Array(), revisions: [] });
      record(200);
      return json(200, { id, name: meta.name });
    }

    const fileMeta = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?fields=/);
    if (method === "GET" && fileMeta) {
      const item = items.get(decodeURIComponent(fileMeta[1]!));
      if (!item || item.trashed) { record(404); return json(404, { error: { message: "Not Found" } }); }
      record(200);
      return json(200, { id: item.id, name: item.name });
    }

    const fileMedia = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media$/);
    if (method === "GET" && fileMedia) {
      const item = items.get(decodeURIComponent(fileMedia[1]!));
      if (!item || item.trashed) { record(404); return json(404, { error: { message: "Not Found" } }); }
      record(200);
      const buf = item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength);
      return { status: 200, headers: { get: () => null }, text: async () => dec.decode(item.bytes), json: async () => JSON.parse(dec.decode(item.bytes)), arrayBuffer: async () => buf };
    }

    if (method === "POST" && url.startsWith("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart")) {
      const raw = init?.body instanceof Uint8Array ? init.body : enc.encode(String(init?.body ?? ""));
      const sep = enc.encode("\r\n\r\n");
      const firstEnd = indexOfBytes(raw, sep, 0);
      const secondStart = firstEnd + 4;
      const metaEnd = indexOfBytes(raw, enc.encode("\r\n--vnote_drive_boundary"), secondStart);
      const meta = JSON.parse(dec.decode(raw.slice(secondStart, metaEnd))) as { name: string; parents?: string[] };
      const bodyStart = indexOfBytes(raw, sep, metaEnd) + 4;
      const bodyEnd = indexOfBytes(raw, enc.encode("\r\n--vnote_drive_boundary--"), bodyStart);
      const bodyBytes = raw.slice(bodyStart, bodyEnd);
      const id = `gd-file-${++seq}`;
      const revId = `rev-${++revSeq}`;
      items.set(id, {
        id,
        name: meta.name,
        mimeType: "application/octet-stream",
        parents: meta.parents ?? [],
        trashed: false,
        bytes: bodyBytes,
        revisions: [{ id: revId, modifiedTime: new Date(Date.UTC(2026, 11, 29, 12, revSeq)).toISOString(), bytes: bodyBytes }],
      });
      record(200);
      return json(200, { id });
    }

    const patchUpload = url.match(/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\/([^?]+)\?uploadType=media$/);
    if (method === "PATCH" && patchUpload) {
      const item = items.get(decodeURIComponent(patchUpload[1]!));
      if (!item || item.trashed) { record(404); return json(404, { error: { message: "Not Found" } }); }
      const bodyBytes = init?.body instanceof Uint8Array ? init.body : enc.encode(String(init?.body ?? ""));
      const revId = `rev-${++revSeq}`;
      item.bytes = bodyBytes;
      item.revisions.push({ id: revId, modifiedTime: new Date(Date.UTC(2026, 11, 29, 12, revSeq)).toISOString(), bytes: bodyBytes });
      record(200);
      return json(200, { id: item.id });
    }

    const delMatch = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)$/);
    if (method === "DELETE" && delMatch) {
      const id = decodeURIComponent(delMatch[1]!);
      items.delete(id);
      record(204);
      return { status: 204, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
    }

    record(404);
    return json(404, { error: { message: `Unmocked ${method} ${url}` } });
  };

  return {
    fetch: fetch as never,
    items,
    log,
    validAccessTokens,
    issueCode(authUrl: string) {
      const u = new URL(authUrl);
      const code = `code-${++seq}`;
      const state = u.searchParams.get("state") ?? "";
      const redirectUri = u.searchParams.get("redirect_uri") ?? "";
      issuedCodes.set(code, { challenge: u.searchParams.get("code_challenge") ?? undefined, redirectUri });
      return `${redirectUri}?code=${code}&state=${state}`;
    },
    expireAccessTokens() {
      validAccessTokens.clear();
    },
    expireNextRequest() {
      expireNextDriveRequest = true;
    },
  };
}

async function createDevice(opts: {
  deviceId: string;
  deviceName: string;
  server: ReturnType<typeof createFakeGoogleServer>;
  clientId: string;
  clientSecret: string;
  folderId: string;
  password: string;
  keychain?: MemoryKeychain;
}) {
  const clock = new FakeClock(Date.UTC(2026, 11, 29, 12, 0));
  const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  const assets = new MemoryAssetStore();
  const keychain = opts.keychain ?? new MemoryKeychain();
  let prefs: Record<string, unknown> = { theme: "light", lang: "es-MX" };
  const syncState = new MemorySyncStateStore({
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    destinationFingerprint: `google-drive:${opts.folderId}`,
    baseManifest: null,
    tombstones: [],
    pendingConflicts: [],
    lastSyncAt: null,
  });
  const tokens = new OAuthTokenStore({
    keychain,
    fetch: opts.server.fetch,
    provider: "google-drive",
    clientId: opts.clientId,
    clientSecret: opts.clientSecret,
    now: () => clock.now(),
  });
  const rawDest = new GoogleDriveDestination({
    fetch: opts.server.fetch,
    getAccessToken: (force) => tokens.getAccessToken(force),
    folderId: opts.folderId,
  });
  const dest = new PackedDestination(new EncryptedDestination(rawDest, opts.password, true));
  const service = new AppBackupService({
    workspaces: mgr,
    assetsFor: () => assets,
    clock,
    device: { deviceId: opts.deviceId, deviceName: opts.deviceName },
    portablePreferences: () => prefs,
  });
  const controller = new UnifiedBackupController({
    service,
    destination: async () => ok(dest),
    clock,
    debounceMs: 60_000,
    maxWaitMs: 60_000,
    bidirectional: {
      syncState,
      buildLocalState: (o) => service.buildLocalState(o),
      buildManifestV4: (f, p, o) => service.buildManifestV4(f, p, o),
      applyRemote: async (plan) => {
        const res = await applyRemoteSync(
          {
            workspaces: mgr,
            assetsFor: () => assets,
            onPreferencesApplied: (next) => { prefs = { ...prefs, ...next }; },
          },
          plan,
        );
        if (!res.ok) throw new Error(res.error.message);
        return res.value;
      },
    },
  });
  return { clock, mgr, assets, keychain, tokens, rawDest, dest, controller, getPrefs: () => prefs, setPrefs: (p: Record<string, unknown>) => { prefs = { ...prefs, ...p }; } };
}

describe("Google Drive full end-to-end flow (Linux ↔ Windows + OAuth + 401 refresh + cifrado + revisiones)", () => {
  const clientId = "12345.apps.googleusercontent.com";
  const clientSecret = "GOCSPX-test-secret-01";

  it("reporta un mensaje claro en español si falta client_secret al intercambiar el código", async () => {
    const server = createFakeGoogleServer({ expectedClientId: clientId, expectedClientSecret: clientSecret });
    const keychain = new MemoryKeychain();
    const res = await connectOAuth({
      provider: "google-drive",
      clientId,
      keychain,
      fetch: server.fetch,
      port: {
        redirectUri: "http://127.0.0.1:45123/cb",
        authorize: async (authUrl) => server.issueCode(authUrl),
      },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toMatch(/secreto de Google Drive/i);
    expect(await keychain.get("oauth:google-drive")).toBeNull();
  });

  it("ejecuta conexión OAuth PKCE, carpeta v-note-backup, renovación 401, sync bidireccional cifrado Linux↔Windows, flushOnClose e historial de revisiones", async () => {
    const server = createFakeGoogleServer({ expectedClientId: clientId, expectedClientSecret: clientSecret });

    // 1. Dispositivo Linux conecta con PKCE y secreto guardado en llavero
    const linuxKeychain = new MemoryKeychain();
    await linuxKeychain.set(oauthClientSecretAccount("google-drive"), clientSecret);
    let prepared = false;
    const conn = await connectOAuth({
      provider: "google-drive",
      clientId,
      clientSecret,
      keychain: linuxKeychain,
      fetch: server.fetch,
      port: {
        redirectUri: "http://127.0.0.1:49001/cb",
        prepare: async () => { prepared = true; },
        authorize: async (authUrl) => {
          const u = new URL(authUrl);
          expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
          expect(u.searchParams.get("code_challenge_method")).toBe("S256");
          expect(u.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/drive.file");
          expect(u.searchParams.get("access_type")).toBe("offline");
          expect(u.searchParams.get("prompt")).toBe("consent");
          return server.issueCode(authUrl);
        },
      },
    });
    expect(prepared).toBe(true);
    expect(conn.ok).toBe(true);
    if (!conn.ok) throw new Error(conn.message);
    expect(conn.account?.email).toBe("ada@example.com");
    const refreshLinux = await linuxKeychain.get("oauth:google-drive");
    expect(refreshLinux).toMatch(/^1\/\/refresh-/);

    // 2. Carpeta dedicada v-note-backup (creación y reutilización, y recuperación tras 401)
    const folder1 = await ensureDriveBackupFolder(server.fetch, conn.accessToken);
    expect(folder1.ok).toBe(true);
    if (!folder1.ok) throw new Error(folder1.error.message);
    const folder2 = await ensureDriveBackupFolder(server.fetch, conn.accessToken);
    expect(folder2.ok && folder2.value.id).toBe(folder1.value.id);

    // 3. Crear dispositivo Linux y subir nota cifrada (probando 401 -> refresh -> retry en folder())
    const linux = await createDevice({
      deviceId: "dev-linux",
      deviceName: "Linux Laptop",
      server,
      clientId,
      clientSecret,
      folderId: "root",
      password: "clave-segura-e2e",
      keychain: linuxKeychain,
    });
    const wsLinux = await linux.mgr.create({ name: "Estudio" });
    if (!wsLinux.ok) throw new Error(wsLinux.error.message);
    const openLinux = await linux.mgr.open(wsLinux.value.id);
    if (!openLinux.ok) throw new Error(openLinux.error.message);
    const pagesLinux = new PageService(openLinux.value.store, linux.clock);
    const page1 = await pagesLinux.create({ title: "Apuntes Linux", kind: "note" });
    if (!page1.ok) throw new Error(page1.error.message);

    server.expireNextRequest(); // fuerza 401 durante folder()/listado
    linux.controller.setContinuous(true);
    linux.controller.notifyChange(wsLinux.value.id);
    const flushRes = await linux.controller.flushOnClose();
    expect(flushRes).not.toBeNull();
    expect(["success", "unchanged"]).toContain(flushRes!.status);
    expect(server.log.some((l) => l.status === 401)).toBe(true);

    // Verificar que los datos guardados en Drive NO exponen el texto plano (cifrado activo)
    const manifestItem = [...server.items.values()].find((it) => it.name === "backup-manifest.json");
    expect(manifestItem).toBeDefined();
    for (const item of server.items.values()) {
      if (item.name === "backup-manifest.json") continue;
      expect(dec.decode(item.bytes)).not.toContain("Apuntes Linux");
    }

    // 4. Dispositivo Windows conecta con su propio token y sincroniza desde la misma carpeta Drive
    const winKeychain = new MemoryKeychain();
    const connWin = await connectOAuth({
      provider: "google-drive",
      clientId,
      clientSecret,
      keychain: winKeychain,
      fetch: server.fetch,
      port: { redirectUri: "http://127.0.0.1:49002/cb", authorize: async (authUrl) => server.issueCode(authUrl) },
    });
    expect(connWin.ok).toBe(true);
    const win = await createDevice({
      deviceId: "dev-win",
      deviceName: "Windows PC",
      server,
      clientId,
      clientSecret,
      folderId: folder1.value.id,
      password: "clave-segura-e2e",
      keychain: winKeychain,
    });
    const winSync1 = await win.controller.syncNow();
    expect(winSync1.status).toBe("success");
    const winList = await win.mgr.list();
    expect(winList.ok && winList.value.map((w) => w.name)).toContain("Estudio");
    const openWin = await win.mgr.open(winList.ok ? winList.value[0]!.id : "");
    if (!openWin.ok) throw new Error(openWin.error.message);
    const pagesWin = new PageService(openWin.value.store, win.clock);
    const repoWin = new PagesRepo(openWin.value.store, win.clock);
    const winPages = await repoWin.tree();
    expect(winPages.some((n) => n.page.title === "Apuntes Linux")).toBe(true);

    // 5. Edición no conflictiva en Windows (nueva página + preferencia portable) y expiración de access token
    win.clock.advance(10_000);
    const page2 = await pagesWin.create({ title: "Apuntes Windows", kind: "note" });
    if (!page2.ok) throw new Error(page2.error.message);
    win.setPrefs({ theme: "esmeralda", lang: "es-MX" });
    server.expireAccessTokens();
    const winSync2 = await win.controller.syncNow();
    expect(winSync2.status).toBe("success");

    // 6. Linux sincroniza y recibe la página y la preferencia sin conflictos
    const linuxSync2 = await linux.controller.syncNow();
    expect(["success", "unchanged"]).toContain(linuxSync2.status);
    const linuxTree = await new PagesRepo(openLinux.value.store, linux.clock).tree();
    expect(linuxTree.map((n) => n.page.title).sort()).toEqual(["Apuntes Linux", "Apuntes Windows"]);
    expect(linux.getPrefs().theme).toBe("esmeralda");
    expect(linux.controller.status().pendingConflicts ?? []).toEqual([]);

    // 7. Historial de revisiones y descarga de una revisión previa (tras 401 renovado)
    server.expireNextRequest();
    const revs = await linux.rawDest.listRevisions();
    expect(revs.ok).toBe(true);
    if (revs.ok) {
      expect(revs.value.length).toBeGreaterThanOrEqual(2);
      const oldest = revs.value[revs.value.length - 1]!;
      const downloaded = await linux.rawDest.downloadRevision(oldest.id);
      expect(downloaded.ok).toBe(true);
    }

    linux.controller.dispose();
    win.controller.dispose();
  });
});
