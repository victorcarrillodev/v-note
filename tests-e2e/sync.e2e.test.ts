// Spec 007, Fase 5 (T-080, T-081): incorporación inicial con respaldo remoto previo y sincronización bidireccional
// con preferencias portables en vivo y aviso de conflicto en el navegador real (sin red real).
import { createHash } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { stableJson } from "../packages/shared/src/kernel/stableJson";
import { FakeGithub } from "../packages/modules/src/backup/application/testSupport/fakeGithub";
import { GitHubDestination } from "../packages/modules/src/backup/application/destinations/githubDestination";
import { PackedDestination } from "../packages/modules/src/backup/application/destinations/packedDestination";
import type { RemoteManifest } from "../packages/modules/src/backup/domain/destination";
import { Page } from "./cdp";
import { clickButton, ensureSpace, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
let activePage: Page | null = null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const enc = new TextEncoder();
const dec = new TextDecoder();

beforeAll(async () => { web = await startWeb(4233, 9433); }, 180000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
afterEach(async () => {
  if (activePage) {
    await activePage.eval("localStorage.clear()").catch(() => {});
    activePage = null;
  }
  await web?.closeAll();
});

const q = (s: string) => JSON.stringify(s);
const labelled = (name: string) =>
  `(() => { const n = ${q(name)}; const ctl = [...document.querySelectorAll('button, [role=switch], [role=radio], [role=tab], input, a')]; return ctl.find(b => { if ((b.getAttribute('aria-label') ?? '').trim() === n) return true; const l = b.id ? document.querySelector('label[for="' + b.id + '"]') : null; return ((l ? l.innerText : b.innerText) ?? '').trim() === n; }); })()`;
const clickControl = (p: Page, name: string) =>
  p.eval(`(() => { const b = ${labelled(name)}; if (!b) throw new Error('sin control ' + ${q(name)}); b.click(); })()`);
const fieldByLabel = (p: Page, text: string, value: string) =>
  p.eval(`(() => { const l = [...document.querySelectorAll('label')].find(x => x.innerText.trim().startsWith(${q(text)})); if (!l) throw new Error('sin campo ' + ${q(text)}); const i = l.querySelector('input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${q(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);

async function fakeGithub(p: Page, gh = new FakeGithub()) {
  await p.route("api.github.com", async (url, req) => {
    const res = await gh.fetch(url.href, {
      method: req.method,
      headers: req.headers,
      ...(req.body ? { body: req.body } : {}),
    });
    return { status: res.status, body: await res.text(), contentType: "application/json" };
  });
  return gh;
}

async function connectGithub(p: Page, gh: FakeGithub) {
  await clickButton(p, "Respaldo");
  await p.waitFor("document.querySelector('[role=radio]')", 10000);
  await p.eval("[...document.querySelectorAll('[role=radio]')].find(r => r.innerText.trim() === 'GitHub').click()");
  await p.waitFor("document.querySelector('input[type=password]')", 10000);
  await fieldByLabel(p, "Token de GitHub", gh.token);
  await fieldByLabel(p, "Propietario", "yo");
  await fieldByLabel(p, "Repositorio", "respaldo");
  await clickControl(p, "Guardar destino");
}

const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

async function buildRemoteV4Commit(
  gh: FakeGithub,
  files: Record<string, string>,
  opts: { updatedAt: number; deviceId: string; deviceName: string; summary?: { workspaceCount: number; pageCount: number } },
) {
  const manifestFiles: RemoteManifest["files"] = {};
  for (const [path, content] of Object.entries(files)) {
    const bytes = enc.encode(content);
    manifestFiles[path] = { sha256: sha256Hex(bytes), size: bytes.byteLength };
  }
  const manifest: RemoteManifest = {
    version: 4,
    maxFormatVersion: 2,
    updatedAt: opts.updatedAt,
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    ...(opts.summary ? { summary: opts.summary } : {}),
    tombstones: [],
    files: manifestFiles,
  };
  await gh.externalCommit({
    ...files,
    "backup-manifest.json": stableJson(manifest),
  });
}

describe("sincronización y respaldo unificado en el navegador real (T-080, T-081)", () => {
  it("T-080: conexión inicial con datos remotos previos muestra SyncOnboardingDialog y trae el espacio al elegir «Traer datos de mi cuenta»", async () => {
    const gh = new FakeGithub();
    const now = Date.UTC(2026, 11, 9, 12, 0);
    await buildRemoteV4Commit(
      gh,
      {
        "app/workspaces.json": stableJson({
          version: 4,
          workspaces: [{ id: "ws-nube", name: "Notas Nube", isCaptureDefault: true }],
        }),
        "workspaces/ws-nube/workspace.json": stableJson({
          formatVersion: 2,
          id: "ws-nube",
          name: "Notas Nube",
          pageCount: 1,
        }),
        "workspaces/ws-nube/trash.json": stableJson([]),
        "workspaces/ws-nube/data/page-nube-1.json": stableJson({
          id: "page-nube-1",
          parentId: null,
          position: "a0",
          title: "Nota en la nube",
          icon: null,
          cover: null,
          kind: "note",
          favorite: false,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          deletedRootId: null,
          blocks: [{
            id: "b1",
            type: "paragraph",
            props: { backgroundColor: "default", textAlignment: "left", textColor: "default" },
            content: [{ type: "text", text: "Contenido remoto", styles: {} }],
            children: [],
          }],
        }),
      },
      {
        updatedAt: now,
        deviceId: "dev-pc-casa",
        deviceName: "PC Casa",
        summary: { workspaceCount: 1, pageCount: 1 },
      },
    );

    const p = await web.open();
    activePage = p;
    await fakeGithub(p, gh);
    await p.waitFor("document.querySelector('aside nav') || document.querySelector('input') || [...document.querySelectorAll('button')].some(b => b.textContent?.toLowerCase().includes('solo en este equipo'))", 20000);
    // Pre-siembra un espacio local vacío (0 páginas) para que hasLocalData === false sin disparar la guía asíncrona.
    await p.eval(`localStorage.clear(); localStorage.setItem('vnote:config', ${q(JSON.stringify({
      version: 1,
      workspaces: [{ id: "ws-local-80", name: "Personal", location: "/workspaces/ws-local-80/space.db", isCaptureDefault: true }],
    }))})`);
    await p.reload();
    try {
      await p.waitFor("document.querySelector('aside nav')", 20000);
    } catch (e) {
      const diag = await p.eval<string>("JSON.stringify({ body: document.body.innerText, ls: localStorage.getItem('vnote:config') })");
      throw new Error(`${String(e)} | diag=${diag} | errors=${JSON.stringify(p.errors)}`);
    }

    await connectGithub(p, gh);

    await p.waitFor("!!document.querySelector('[role=dialog]')", 15000);
    const dialogText = await p.eval<string>("document.querySelector('[role=dialog]')?.innerText ?? ''");
    expect(dialogText).toMatch(/1\s+espacios\s+y\s+1\s+p[áa]ginas/i);
    expect(dialogText).toContain("PC Casa");

    await p.eval(`(() => { const d = document.querySelector('[role=dialog]'); const b = [...d.querySelectorAll('button')].find(x => x.innerText.trim() === 'Traer datos de mi cuenta'); if (!b) throw new Error('sin botón Traer datos'); b.click(); })()`);
    try {
      await p.waitFor("!document.querySelector('[role=dialog]')", 20000);
    } catch (e) {
      const diag = await p.eval<string>("JSON.stringify({ body: document.body.innerText, dialog: document.querySelector('[role=dialog]')?.innerText })");
      throw new Error(`${String(e)} | diag=${diag} | errors=${JSON.stringify(p.errors)}`);
    }
    await p.waitFor("document.body.innerText.includes('Notas Nube')", 20000);
    await p.waitFor("[...document.querySelectorAll('[role=treeitem]')].some(e => e.getAttribute('aria-label') === 'Nota en la nube')", 20000);
    await p.eval("localStorage.clear()");
  }, 180000);

  it("T-081: sincronización bidireccional aplica preferencia portable en vivo (data-palette) y combina cambios de título sin crear copia de conflicto (Spec 018 §8)", async () => {
    const p = await web.open();
    activePage = p;
    const gh = await fakeGithub(p);
    await ensureSpace(p, "Personal");
    await newPage(p, "Nota base");

    await connectGithub(p, gh);
    await p.waitFor(`!!${labelled("Respaldar ahora")}`, 15000);
    await clickControl(p, "Respaldar ahora");
    await p.waitFor("document.body.innerText.includes('Al día') && !document.body.innerText.includes('Sincronizando')", 30000);
    for (let i = 0; i < 40 && !gh.headSha(); i++) await sleep(150);
    expect(gh.headSha()).not.toBeNull();

    // Lee el respaldo actual a través de PackedDestination + GitHubDestination (igual que la app).
    const ghDest = new PackedDestination(new GitHubDestination({
      token: gh.token, owner: "yo", repo: "respaldo", fetch: gh.fetch as never,
    }));
    const dl = await ghDest.downloadAll();
    if (!dl.ok) throw new Error(dl.error.message);
    const readHeadRes = await ghDest.readManifest();
    if (!readHeadRes.ok || !readHeadRes.value) throw new Error("sin manifest remoto");
    const manifest = readHeadRes.value;
    const pagePath = [...dl.value.keys()].find((k) => /^workspaces\/[^/]+\/data\/[^/]+\.json$/.test(k) && dec.decode(dl.value.get(k)!).includes("Nota base"));
    if (!pagePath) throw new Error("No se encontró 'Nota base' en el respaldo remoto");
    const pageJson = JSON.parse(dec.decode(dl.value.get(pagePath)!)) as Record<string, unknown>;

    const futureTs = Date.now() + 120_000;
    pageJson.title = "Nota remota";
    pageJson.updatedAt = futureTs;

    const updatedPageText = stableJson(pageJson);
    const updatedPrefsText = stableJson({
      version: 2,
      entries: {
        theme: { value: "esmeralda", updatedAt: futureTs, deviceId: "dev-tablet" },
      },
    });
    const nextManifest: RemoteManifest = {
      ...manifest,
      version: 4,
      updatedAt: futureTs,
      deviceId: "dev-tablet",
      deviceName: "Tablet",
      files: {
        ...manifest.files,
        [pagePath]: { sha256: sha256Hex(enc.encode(updatedPageText)), size: enc.encode(updatedPageText).byteLength },
        "app/preferences.json": { sha256: sha256Hex(enc.encode(updatedPrefsText)), size: enc.encode(updatedPrefsText).byteLength },
      },
    };
    const pushRes = await ghDest.applyChanges({
      put: [
        { path: pagePath, bytes: enc.encode(updatedPageText), sha256: sha256Hex(enc.encode(updatedPageText)), size: enc.encode(updatedPageText).byteLength },
        { path: "app/preferences.json", bytes: enc.encode(updatedPrefsText), sha256: sha256Hex(enc.encode(updatedPrefsText)), size: enc.encode(updatedPrefsText).byteLength },
      ],
      remove: [],
      nextManifest,
      expectedRevision: manifest.revision ?? null,
    });
    if (!pushRes.ok) throw new Error(pushRes.error.message);

    // Edición local concurrente sobre la misma página.
    await p.eval("[...document.querySelectorAll('[role=treeitem]')].find(e => e.getAttribute('aria-label') === 'Nota base').click()");
    await p.waitFor("document.querySelector('[aria-label=\"Título de la página\"]')?.value === 'Nota base'", 10000);
    await sleep(300);
    await p.click('[aria-label="Título de la página"]');
    await p.eval(`(() => { const i = document.querySelector('[aria-label="Título de la página"]'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(i, 'Nota local'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await p.key("Enter", "Enter", 13);
    await p.waitFor("[...document.querySelectorAll('[role=treeitem]')].some(e => e.getAttribute('aria-label') === 'Nota local')", 10000);
    await sleep(300);

    // Salir de la página activa (Respaldo) antes de sincronizar para que ActiveEditorGuard no difiera el título.
    await clickButton(p, "Respaldo");
    await p.waitFor(`!!${labelled("Sincronizar ahora")}`, 10000);
    await clickControl(p, "Sincronizar ahora");

    await p.waitFor("document.documentElement.getAttribute('data-palette') === 'esmeralda'", 30000);
    expect(await p.eval<string>("document.documentElement.getAttribute('data-theme')")).toBe("dark");

    // Spec 018 §8 (RF-98/RF-102): editar solo el título en ambos equipos se combina sin copia ni aviso de conflicto.
    try {
      await p.waitFor("[...document.querySelectorAll('[role=treeitem]')].some(e => e.getAttribute('aria-label') === 'Nota remota')", 15000);
    } catch (e) {
      const items = await p.eval<string>("JSON.stringify([...document.querySelectorAll('[role=treeitem]')].map(e => e.getAttribute('aria-label')))");
      const afterDl = await ghDest.downloadAll();
      const afterTitle = afterDl.ok && afterDl.value.get(pagePath) ? (JSON.parse(dec.decode(afterDl.value.get(pagePath)!)) as { title?: string }).title : "<missing>";
      throw new Error(`${String(e)} | items=${items} | remoteTitleAfter=${afterTitle} | errors=${JSON.stringify(p.errors)}`);
    }
    expect(await p.eval<boolean>("!!document.querySelector('[role=region][aria-label=\"Conflictos pendientes\"]')")).toBe(false);
    expect(await p.eval<boolean>("[...document.querySelectorAll('[role=treeitem]')].some(e => (e.getAttribute('aria-label') ?? '').includes('(conflicto -'))")).toBe(false);
    await p.eval("localStorage.clear()");
    expect(p.errors).toEqual([]);
  }, 180000);
});
