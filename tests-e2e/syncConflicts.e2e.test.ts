// Spec 018 §8 (T-122): limpieza de copias heredadas iguales (RF-110), botón «Revisar conflictos» (RF-106),
// comparación lado a lado (RF-107) y resolución con «Usar la otra», «Conservar ambas» y «Usar esta» (RF-103, RF-109).
import { createHash } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { stableJson } from "../packages/shared/src/kernel/stableJson";
import { FakeGithub } from "../packages/modules/src/backup/application/testSupport/fakeGithub";
import type { RemoteManifest } from "../packages/modules/src/backup/domain/destination";
import { Page } from "./cdp";
import { clickButton, openFromTree, startWeb, type Web } from "./webHarness";

let web: Web;
let activePage: Page | null = null;
const enc = new TextEncoder();
const q = (s: string) => JSON.stringify(s);
const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

beforeAll(async () => { web = await startWeb(4234, 9434); }, 180000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
afterEach(async () => {
  if (activePage) {
    await activePage.eval("localStorage.clear()").catch(() => {});
    activePage = null;
  }
  await web?.closeAll();
});

const fieldByLabel = (p: Page, text: string, value: string) =>
  p.eval(`(() => { const l = [...document.querySelectorAll('label')].find(x => x.innerText.trim().startsWith(${q(text)})); if (!l) throw new Error('sin campo ' + ${q(text)}); const i = l.querySelector('input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${q(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);

async function fakeGithub(p: Page, gh: FakeGithub) {
  await p.route("api.github.com", async (url, req) => {
    const res = await gh.fetch(url.href, {
      method: req.method,
      headers: req.headers,
      ...(req.body ? { body: req.body } : {}),
    });
    return { status: res.status, body: await res.text(), contentType: "application/json" };
  });
}

function makePage(id: string, title: string, position: string, now: number, text: string, blockId = "b1") {
  return stableJson({
    id,
    parentId: null,
    position,
    title,
    icon: null,
    cover: null,
    kind: "note",
    favorite: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    deletedRootId: null,
    blocks: [{
      id: blockId,
      type: "paragraph",
      props: { backgroundColor: "default", textAlignment: "left", textColor: "default" },
      content: [{ type: "text", text, styles: {} }],
      children: [],
    }],
  });
}

async function seedRemoteWithConflicts(gh: FakeGithub, now: number) {
  const files: Record<string, string> = {
    "app/workspaces.json": stableJson({
      version: 4,
      workspaces: [{ id: "ws-conf", name: "Estudio", isCaptureDefault: true }],
    }),
    "workspaces/ws-conf/workspace.json": stableJson({
      formatVersion: 2,
      id: "ws-conf",
      name: "Estudio",
      pageCount: 8,
    }),
    "workspaces/ws-conf/trash.json": stableJson([]),
    // Copia idéntica -> RF-110 debe mandarla a la papelera
    "workspaces/ws-conf/data/p-igual.json": makePage("p-igual", "Igual", "a0", now, "Mismo texto"),
    "workspaces/ws-conf/data/p-igual-conflict-aa00.json": makePage("p-igual-conflict-aa00", "Igual (conflicto - Windows, 2026-12-28 09:00)", "a1", now, "Mismo texto", "b-otro"),
    // Distinta 1 -> Usar la otra
    "workspaces/ws-conf/data/p-redes.json": makePage("p-redes", "Redes", "a2", now, "Versión local Linux"),
    "workspaces/ws-conf/data/p-redes-conflict-bb11.json": makePage("p-redes-conflict-bb11", "Redes (conflicto - Windows, 2026-12-28 10:00)", "a3", now, "Versión remota Windows"),
    // Distinta 2 -> Conservar ambas
    "workspaces/ws-conf/data/p-sis.json": makePage("p-sis", "Sistemas", "a4", now, "Local sistemas"),
    "workspaces/ws-conf/data/p-sis-conflict-cc22.json": makePage("p-sis-conflict-cc22", "Sistemas (conflicto - Tablet, 2026-12-28 11:00)", "a5", now, "Tablet sistemas"),
    // Distinta 3 -> Usar esta
    "workspaces/ws-conf/data/p-bd.json": makePage("p-bd", "Bases", "a6", now, "Local bases"),
    "workspaces/ws-conf/data/p-bd-conflict-dd33.json": makePage("p-bd-conflict-dd33", "Bases (conflicto - Laptop, 2026-12-28 12:00)", "a7", now, "Laptop bases"),
  };
  const manifestFiles: RemoteManifest["files"] = {};
  for (const [path, content] of Object.entries(files)) {
    const bytes = enc.encode(content);
    manifestFiles[path] = { sha256: sha256Hex(bytes), size: bytes.byteLength };
  }
  const manifest: RemoteManifest = {
    version: 4,
    maxFormatVersion: 2,
    updatedAt: now,
    deviceId: "dev-win",
    deviceName: "Windows",
    summary: { workspaceCount: 1, pageCount: 8 },
    tombstones: [],
    files: manifestFiles,
  };
  await gh.externalCommit({
    ...files,
    "backup-manifest.json": stableJson(manifest),
  });
}

describe("Spec 018 §8 — Revisión de conflictos en navegador real (T-122)", () => {
  it("limpia copias iguales, abre revisión lado a lado y resuelve con Usar la otra, Conservar ambas y Usar esta", async () => {
    const gh = new FakeGithub();
    const now = Date.UTC(2026, 11, 28, 12, 0);
    await seedRemoteWithConflicts(gh, now);

    const p = await web.open();
    activePage = p;
    await fakeGithub(p, gh);
    await p.waitFor("document.querySelector('aside nav') || document.querySelector('input') || [...document.querySelectorAll('button')].some(b => b.textContent?.toLowerCase().includes('solo en este equipo'))", 20000);
    await p.eval(`localStorage.clear(); localStorage.setItem('vnote:config', ${q(JSON.stringify({
      version: 1,
      workspaces: [{ id: "ws-local-c", name: "Personal", location: "/workspaces/ws-local-c/space.db", isCaptureDefault: true }],
    }))})`);
    await p.reload();
    await p.waitFor("document.querySelector('aside nav')", 20000);

    // Conectar GitHub y traer los datos con copias de conflicto
    await clickButton(p, "Respaldo");
    await p.waitFor("document.querySelector('[role=radio]')", 10000);
    await p.eval("[...document.querySelectorAll('[role=radio]')].find(r => r.innerText.trim() === 'GitHub').click()");
    await p.waitFor("document.querySelector('input[type=password]')", 10000);
    await fieldByLabel(p, "Token de GitHub", gh.token);
    await fieldByLabel(p, "Propietario", "yo");
    await fieldByLabel(p, "Repositorio", "respaldo");
    await clickButton(p, "Guardar destino");

    await p.waitFor("!!document.querySelector('[role=dialog]')", 15000);
    await p.eval(`(() => { const d = document.querySelector('[role=dialog]'); const b = [...d.querySelectorAll('button')].find(x => x.innerText.trim() === 'Traer datos de mi cuenta'); if (!b) throw new Error('sin Traer datos'); b.click(); })()`);
    await p.waitFor("!document.querySelector('[role=dialog]')", 20000);
    await p.waitFor("[...document.querySelectorAll('[role=treeitem]')].some(e => e.getAttribute('aria-label') === 'Redes')", 20000);

    // Recargar para ejecutar runLegacyConflictCleanupOnce al iniciar
    await p.reload();
    await p.waitFor("!!document.querySelector('[role=region][aria-label=\"Conflictos pendientes\"]')", 25000);

    // La copia idéntica («Igual (conflicto - ...)») fue enviada a la papelera (no está en el árbol)
    expect(await p.eval<boolean>("[...document.querySelectorAll('[role=treeitem]')].some(e => (e.getAttribute('aria-label') ?? '').startsWith('Igual (conflicto'))")).toBe(false);
    // Las 3 copias distintas siguen pendientes
    const noticeText = await p.eval<string>("document.querySelector('[role=region][aria-label=\"Conflictos pendientes\"]').innerText");
    expect(noticeText).toContain("3 páginas con cambios por revisar");

    // Abrir diálogo desde la insignia «Revisar conflictos»
    await p.eval(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === 'Revisar conflictos'); if (!b) throw new Error('sin Revisar conflictos'); b.click(); })()`);
    await p.waitFor("!!document.querySelector('[role=dialog]') && document.querySelector('[role=dialog]').innerText.includes('En este equipo')", 15000);

    // Resolver las 3 copias distintas independientemente del orden y ancho de ventana
    const resolvedChoices: string[] = [];
    for (let step = 0; step < 3; step++) {
      try {
        await p.waitFor("(() => { const d = document.querySelector('[role=dialog]'); return !!d && (d.innerText.includes('Versión remota Windows') || d.innerText.includes('Tablet sistemas') || d.innerText.includes('Laptop bases')); })()", 10000);
      } catch (e) {
        const diag = await p.eval<string>("JSON.stringify({ dialog: document.querySelector('[role=dialog]')?.innerText ?? '<no dialog>', syncState: localStorage.getItem('vnote:sync-state') ?? localStorage.getItem('vnote.syncState') ?? Object.keys(localStorage).map(k => [k, localStorage.getItem(k)?.slice(0, 300)]) })");
        throw new Error(`${String(e)} | step=${step} | resolved=${JSON.stringify(resolvedChoices)} | diag=${diag} | errors=${JSON.stringify(p.errors)}`);
      }
      const txt = await p.eval<string>("document.querySelector('[role=dialog]').innerText");
      let btn = "Usar esta";
      let marker = "Laptop bases";
      if (txt.includes("Versión remota Windows")) { btn = "Usar la otra"; marker = "Versión remota Windows"; }
      else if (txt.includes("Tablet sistemas")) { btn = "Conservar ambas"; marker = "Tablet sistemas"; }
      resolvedChoices.push(btn);
      await p.eval(`(() => { const d = document.querySelector('[role=dialog]'); const b = [...d.querySelectorAll('button')].find(x => x.innerText.trim() === ${q(btn)}); if (!b) throw new Error('sin ' + ${q(btn)}); b.click(); })()`);
      await p.waitFor(`!document.querySelector('[role=dialog]').innerText.includes(${q(marker)})`, 10000);
    }
    expect(resolvedChoices.sort()).toEqual(["Conservar ambas", "Usar esta", "Usar la otra"]);
    await p.waitFor("document.querySelector('[role=dialog]').innerText.includes('No hay conflictos pendientes')", 10000);

    // Cerrar diálogo y comprobar que desaparecieron aviso e insignia
    await p.eval(`(() => { const d = document.querySelector('[role=dialog]'); const b = [...d.querySelectorAll('button')].find(x => x.innerText.trim() === 'Cerrar revisión' || x.getAttribute('aria-label') === 'Cerrar revisión'); if (!b) throw new Error('sin cerrar'); b.click(); })()`);
    await p.waitFor("!document.querySelector('[role=dialog]')", 10000);
    await p.waitFor("!document.querySelector('[role=region][aria-label=\"Conflictos pendientes\"]')", 10000);
    expect(await p.eval<boolean>("[...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'Revisar conflictos')")).toBe(false);

    // Verificar que Sistemas (Tablet) quedó como página normal y Redes tiene el texto remoto
    await p.waitFor("[...document.querySelectorAll('[role=treeitem]')].some(e => e.getAttribute('aria-label') === 'Sistemas (Tablet)')", 10000);
    await openFromTree(p, "Redes");
    await p.waitFor("document.querySelector('.bn-editor')?.innerText.includes('Versión remota Windows')", 10000);
    expect(p.errors).toEqual([]);
  }, 180000);
});
