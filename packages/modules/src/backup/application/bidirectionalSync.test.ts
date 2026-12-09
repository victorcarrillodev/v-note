import { describe, it, expect } from "vitest";
import { FakeClock } from "@vnote/shared";
import {
  DocStore,
  MemoryAssetStore,
  PageService,
  PagesRepo,
  fromYjs,
  type AssetStore,
} from "@vnote/modules/content";
import { appendTextUpdate, para, updateFor } from "@vnote/modules/content/testing/builders";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { GoogleDriveDestination } from "./destinations/googleDriveDestination";
import { AppBackupService, type BaseManifestStore } from "./appBackupService";

/** Simulador realista de Google Drive API v3 compartido por varias PCs. */
function makeSharedGoogleDrive() {
  const files = new Map<string, { id: string; name: string; parents: string[]; bytes: Uint8Array }>();
  let seq = 0;
  let mediaDownloads = 0;
  let mediaUploads = 0;

  const fetch = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
    const method = init?.method ?? "GET";
    if (method === "GET" && url.includes("/drive/v3/files?")) {
      const m = [...files.values()].find((f) => f.name === "backup-manifest.json");
      return {
        ok: true,
        status: 200,
        text: async () => "",
        json: async () => ({ files: m ? [{ id: m.id, name: m.name }] : [] }),
      };
    }
    if (method === "GET" && url.includes("?alt=media")) {
      const id = decodeURIComponent(url.split("/files/")[1]!.split("?")[0]!);
      const f = files.get(id);
      if (!f) return { ok: false, status: 404, text: async () => "not found", json: async () => ({}) };
      mediaDownloads++;
      const copy = new Uint8Array(f.bytes.byteLength);
      copy.set(f.bytes);
      return {
        ok: true,
        status: 200,
        text: async () => new TextDecoder().decode(copy),
        json: async () => JSON.parse(new TextDecoder().decode(copy)),
        arrayBuffer: async () => copy.buffer,
      };
    }
    if (method === "POST" && url.includes("uploadType=multipart")) {
      mediaUploads++;
      const raw = init?.body instanceof Uint8Array ? init.body : new TextEncoder().encode(String(init?.body ?? ""));
      const text = new TextDecoder("latin1").decode(raw);
      const name = text.match(/"name":"([^"]+)"/)?.[1] ?? "unknown";
      const sep = "\r\n\r\n";
      const firstSep = text.indexOf(sep);
      const secondSep = text.indexOf(sep, firstSep + sep.length);
      const endBoundary = text.lastIndexOf("\r\n--");
      const bodyStart = secondSep + sep.length;
      const bytes = raw.slice(bodyStart, endBoundary);
      const id = `drive-file-${++seq}`;
      files.set(id, { id, name, parents: ["folder-1"], bytes });
      return { ok: true, status: 200, text: async () => "", json: async () => ({ id }) };
    }
    if (method === "PATCH" && url.includes("/upload/drive/v3/files/")) {
      mediaUploads++;
      const id = decodeURIComponent(url.split("/files/")[1]!.split("?")[0]!);
      const f = files.get(id);
      if (!f) return { ok: false, status: 404, text: async () => "not found", json: async () => ({}) };
      const bytes = init?.body instanceof Uint8Array ? init.body : new TextEncoder().encode(String(init?.body ?? ""));
      f.bytes = new Uint8Array(bytes);
      return { ok: true, status: 200, text: async () => "", json: async () => ({ id }) };
    }
    if (method === "DELETE" && url.includes("/drive/v3/files/")) {
      const id = decodeURIComponent(url.split("/files/")[1]!.split("?")[0]!);
      files.delete(id);
      return { ok: true, status: 204, text: async () => "", json: async () => ({}) };
    }
    return { ok: true, status: 200, text: async () => "", json: async () => ({ id: "folder-1", name: "v-note-backup" }) };
  };

  return {
    files,
    stats: () => ({ mediaDownloads, mediaUploads }),
    resetStats: () => { mediaDownloads = 0; mediaUploads = 0; },
    client: () => new GoogleDriveDestination({ fetch: fetch as never, getAccessToken: async () => "token-ok", folderId: "folder-1" }),
  };
}

function makePc(initialTime = Date.UTC(2026, 11, 8, 10, 0)) {
  const clock = new FakeClock(initialTime);
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  const assetsMap = new Map<string, AssetStore>();
  const assetsFor = (loc: string) => {
    if (!assetsMap.has(loc)) assetsMap.set(loc, new MemoryAssetStore());
    return assetsMap.get(loc)!;
  };
  let savedManifest: ReturnType<BaseManifestStore["load"]> = null;
  const manifestStore: BaseManifestStore = {
    load: () => savedManifest,
    save: (m) => { savedManifest = m; },
  };
  const writeEvents: string[] = [];
  workspaces.onWrite((id) => writeEvents.push(id));

  let prefsState: Record<string, unknown> = {};
  const service = new AppBackupService({
    workspaces,
    assetsFor,
    clock,
    manifestStore,
    preferences: () => prefsState,
    onRemotePreferences: (incoming) => { prefsState = { ...prefsState, ...incoming }; },
  });
  return {
    clock,
    workspaces,
    assetsFor,
    service,
    writeEvents,
    getPrefs: () => prefsState,
    setPrefs: (p: Record<string, unknown>) => { prefsState = p; },
  };
}

async function editExistingPage(pc: ReturnType<typeof makePc>, wsId: string, pageId: string, extraText: string): Promise<void> {
  const opened = await pc.workspaces.open(wsId);
  if (!opened.ok) throw new Error("open");
  const docRes = await new DocStore(opened.value.store, pc.clock).load(pageId);
  if (!docRes.ok) throw new Error("load doc");
  const update = appendTextUpdate(docRes.value, extraText);
  const saved = await new PageService(opened.value.store, pc.clock).saveUpdate(pageId, update);
  if (!saved.ok) throw new Error("saveUpdate");
}

async function pageText(pc: ReturnType<typeof makePc>, wsId: string, pageId: string): Promise<string> {
  const opened = await pc.workspaces.open(wsId);
  if (!opened.ok) throw new Error("open");
  const doc = await new DocStore(opened.value.store, pc.clock).load(pageId);
  if (!doc.ok) throw new Error("doc");
  const blocks = fromYjs(doc.value.getXmlFragment("doc"));
  return blocks
    .map((b) => (Array.isArray(b.content) ? b.content.map((i) => (i.type === "text" ? i.text : "")).join("") : ""))
    .join("\n");
}

describe("Sincronización bidireccional multi-PC sobre Google Drive (Fase 3)", () => {
  it("refleja páginas, subpáginas, ediciones y renombrados entre 3 PCs sin «(restaurado)», sin duplicados y sin eco", async () => {
    const drive = makeSharedGoogleDrive();
    const pcA = makePc();
    const pcB = makePc();
    const pcC = makePc();

    const destA = drive.client();
    const destB = drive.client();
    const destC = drive.client();

    // 1. En PC A se crea el espacio "Sistemas" con color, página raíz y subpágina
    const wsCreated = await pcA.workspaces.create({ name: "Sistemas", color: "#ff5500" });
    if (!wsCreated.ok) throw new Error("ws");
    const wsId = wsCreated.value.id;
    const openA = await pcA.workspaces.open(wsId);
    if (!openA.ok) throw new Error("openA");
    const svcA = new PageService(openA.value.store, pcA.clock);
    const pRoot = await svcA.create({ title: "Procesos" });
    if (!pRoot.ok) throw new Error("pRoot");
    await svcA.saveUpdate(pRoot.value.id, updateFor([para("Introducción a procesos")]));
    const pSub = await svcA.create({ title: "Hilos", parentId: pRoot.value.id });
    if (!pSub.ok) throw new Error("pSub");
    await svcA.saveUpdate(pSub.value.id, updateFor([para("Memoria compartida")]));
    // Una página extra que NO se volverá a tocar (para comprobar que luego no se re-descarga)
    const pUntouched = await svcA.create({ title: "Bibliografía" });
    if (!pUntouched.ok) throw new Error("pUntouched");
    await svcA.saveUpdate(pUntouched.value.id, updateFor([para("Tanenbaum")]));
    pcA.setPrefs({ theme: "dark" });

    expect((await pcA.service.syncTo(destA)).status).toBe("success");

    // 2. PC B tenía un espacio vacío recién creado llamado "Sistemas" y vincula Google Drive:
    // debe absorber el vacío, quedar exactamente con el mismo id/nombre/color sin "(restaurado)" y sin disparar onWrite
    await pcB.workspaces.create({ name: "Sistemas" });
    pcB.writeEvents.length = 0;
    const firstPullB = await pcB.service.syncTo(destB);
    expect(firstPullB.status === "success" || firstPullB.status === "unchanged").toBe(true);
    expect(pcB.writeEvents).toEqual([]); // cero eco en onWrite

    const listB = await pcB.workspaces.list();
    if (!listB.ok) throw new Error("listB");
    expect(listB.value).toHaveLength(1);
    expect(listB.value[0]).toMatchObject({ id: wsId, name: "Sistemas", color: "#ff5500" });
    expect(await pageText(pcB, wsId, pSub.value.id)).toBe("Memoria compartida");
    expect(pcB.getPrefs()).toMatchObject({ theme: "dark" });

    // 3. PC A edita solo la subpágina "Hilos" y agrega una sub-subpágina "Semáforos"
    pcA.clock.advance(10_000);
    await editExistingPage(pcA, wsId, pSub.value.id, " y sincronización");
    const pSub2 = await svcA.create({ title: "Semáforos", parentId: pSub.value.id });
    if (!pSub2.ok) throw new Error("pSub2");
    await svcA.saveUpdate(pSub2.value.id, updateFor([para("Dijkstra P y V")]));
    pcA.service.invalidateWorkspace(wsId);
    expect((await pcA.service.syncTo(destA, { dirtyWorkspaceIds: new Set([wsId]) })).status).toBe("success");

    // 4. PC B sincroniza: solo descarga el manifiesto + los archivos modificados (NO Bibliografía ni Procesos), y sube 0 archivos
    drive.resetStats();
    pcB.writeEvents.length = 0;
    const pullB2 = await pcB.service.syncTo(destB);
    expect(pcB.writeEvents).toEqual([]);
    expect(drive.stats().mediaUploads).toBe(0); // puro pull: no re-sube nada a Drive
    // 1 lectura de manifiesto + workspace.json + Hilos.json + Semáforos.json (<= 4 descargas, sin bajar Bibliografía ni Procesos ni .md)
    expect(drive.stats().mediaDownloads).toBeLessThanOrEqual(4);
    expect(pullB2.status !== "failed" && pullB2.status !== "cancelled" && pullB2.pulled?.touchedWorkspaceIds).toEqual([wsId]);
    expect(await pageText(pcB, wsId, pSub.value.id)).toBe("Memoria compartida y sincronización");
    expect(await pageText(pcB, wsId, pSub2.value.id)).toBe("Dijkstra P y V");

    // 5. Ahora PC B escribe en "Semáforos" y renombra el espacio; tanto PC A como una tercera PC C ven todo reflejado
    pcB.clock.advance(20_000);
    await editExistingPage(pcB, wsId, pSub2.value.id, " + Mutex");
    await pcB.workspaces.rename(wsId, "Sistemas Computacionales");
    pcB.service.invalidateWorkspace(wsId);
    expect((await pcB.service.syncTo(destB, { dirtyWorkspaceIds: new Set([wsId]) })).status).toBe("success");

    await pcA.service.syncTo(destA);
    await pcC.service.syncTo(destC);

    for (const pc of [pcA, pcB, pcC]) {
      const l = await pc.workspaces.list();
      if (!l.ok) throw new Error("list");
      expect(l.value.map((w) => ({ id: w.id, name: w.name }))).toEqual([{ id: wsId, name: "Sistemas Computacionales" }]);
      expect(await pageText(pc, wsId, pSub2.value.id)).toBe("Dijkstra P y V + Mutex");
    }
  });

  it("fusiona ediciones concurrentes sin red en páginas distintas sin crear copias de conflicto ni perder cambios", async () => {
    const drive = makeSharedGoogleDrive();
    const pcA = makePc();
    const pcB = makePc();
    const destA = drive.client();
    const destB = drive.client();

    const ws = await pcA.workspaces.create({ name: "Apuntes" });
    if (!ws.ok) throw new Error("ws");
    const wsId = ws.value.id;
    const openA = await pcA.workspaces.open(wsId);
    if (!openA.ok) throw new Error("openA");
    const svcA = new PageService(openA.value.store, pcA.clock);
    const p1 = await svcA.create({ title: "Página 1" });
    const p2 = await svcA.create({ title: "Página 2" });
    if (!p1.ok || !p2.ok) throw new Error("pages");
    await svcA.saveUpdate(p1.value.id, updateFor([para("Base 1")]));
    await svcA.saveUpdate(p2.value.id, updateFor([para("Base 2")]));

    await pcA.service.syncTo(destA);
    await pcB.service.syncTo(destB);

    // Sin sincronizar entre sí: PC A edita Página 1 y PC B edita Página 2
    pcA.clock.advance(5_000);
    await editExistingPage(pcA, wsId, p1.value.id, " - Editada en PC A");
    pcA.service.invalidateWorkspace(wsId);

    pcB.clock.advance(6_000);
    await editExistingPage(pcB, wsId, p2.value.id, " - Editada en PC B");
    pcB.service.invalidateWorkspace(wsId);

    // PC A sube primero; luego PC B hace pull-before-push; luego PC A recibe lo de PC B
    expect((await pcA.service.syncTo(destA)).status).toBe("success");
    const resB = await pcB.service.syncTo(destB);
    expect(resB.status).toBe("success");
    await pcA.service.syncTo(destA);

    for (const pc of [pcA, pcB]) {
      const opened = await pc.workspaces.open(wsId);
      if (!opened.ok) throw new Error("open");
      const tree = await new PagesRepo(opened.value.store, pc.clock).tree();
      expect(tree).toHaveLength(2); // cero copias de conflicto
      expect(await pageText(pc, wsId, p1.value.id)).toBe("Base 1 - Editada en PC A");
      expect(await pageText(pc, wsId, p2.value.id)).toBe("Base 2 - Editada en PC B");
    }
  });

  it("en edición simultánea offline de la MISMA página conserva la más reciente y guarda la otra como «(conflicto ...)»", async () => {
    const drive = makeSharedGoogleDrive();
    const pcA = makePc(Date.UTC(2026, 11, 8, 12, 0));
    const pcB = makePc(Date.UTC(2026, 11, 8, 12, 0));
    const destA = drive.client();
    const destB = drive.client();

    const ws = await pcA.workspaces.create({ name: "Tesis" });
    if (!ws.ok) throw new Error("ws");
    const wsId = ws.value.id;
    const openA = await pcA.workspaces.open(wsId);
    if (!openA.ok) throw new Error("openA");
    const svcA = new PageService(openA.value.store, pcA.clock);
    const p = await svcA.create({ title: "Capítulo 1" });
    if (!p.ok) throw new Error("p");
    await svcA.saveUpdate(p.value.id, updateFor([para("Borrador inicial")]));

    await pcA.service.syncTo(destA);
    await pcB.service.syncTo(destB);

    // Ambos editan Capítulo 1 antes de sincronizar: PC A a las 12:05 y PC B a las 12:10 (más reciente)
    pcA.clock.set(Date.UTC(2026, 11, 8, 12, 5));
    await editExistingPage(pcA, wsId, p.value.id, " + texto de PC A");
    pcA.service.invalidateWorkspace(wsId);

    pcB.clock.set(Date.UTC(2026, 11, 8, 12, 10));
    await editExistingPage(pcB, wsId, p.value.id, " + texto más reciente de PC B");
    pcB.service.invalidateWorkspace(wsId);

    // PC A sube a Drive; luego PC B sincroniza (detecta conflicto, conserva su versión más reciente y crea copia de conflicto con la de PC A)
    await pcA.service.syncTo(destA);
    const conflictSync = await pcB.service.syncTo(destB);
    expect(conflictSync.status).toBe("success");
    if (conflictSync.status === "success") {
      expect(conflictSync.pulled?.conflictCopiesCreated).toHaveLength(1);
    }

    // PC A sincroniza y converge con PC B: ambas tienen la versión ganadora + la copia de conflicto
    await pcA.service.syncTo(destA);

    for (const pc of [pcA, pcB]) {
      const opened = await pc.workspaces.open(wsId);
      if (!opened.ok) throw new Error("open");
      const tree = await new PagesRepo(opened.value.store, pc.clock).tree();
      expect(tree).toHaveLength(2);
      const main = tree.find((n) => n.page.id === p.value.id)!;
      const conflict = tree.find((n) => n.page.id !== p.value.id)!;
      expect(main.page.title).toBe("Capítulo 1");
      expect(conflict.page.title).toContain("Capítulo 1 (conflicto ");
      expect(await pageText(pc, wsId, main.page.id)).toBe("Borrador inicial + texto más reciente de PC B");
      expect(await pageText(pc, wsId, conflict.page.id)).toBe("Borrador inicial + texto de PC A");
    }
  });
});
