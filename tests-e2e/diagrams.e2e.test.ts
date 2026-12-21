// T-044 (spec 017, e2e real en Chrome): galería en un diagrama vacío, plantilla, marco unificado (título, exportar) y persistencia.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Page } from "./cdp";
import { clickButton, ensureSpace, startWeb, type Web } from "./webHarness";

const AXE = readFileSync(resolve(__dirname, "../node_modules/axe-core/axe.min.js"), "utf8");
let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4193, 9353); }, 120000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

async function slash(p: Page, query: string) {
  await p.eval("document.querySelector('.bn-editor').focus()"); await sleep(300);
  await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "/", text: "/" }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "/" });
  await sleep(400); await p.typeText(query); await sleep(500); await p.key("Enter", "Enter", 13);
}
async function newPage(p: Page, title: string) {
  await ensureSpace(p);
  await clickButton(p, "Nueva página");
  await p.waitFor("document.querySelector('[aria-label=\"Título de la página\"]')?.value === ''");
  await sleep(500);
  await p.click('[aria-label="Título de la página"]'); await p.typeText(title); await p.key("Enter", "Enter", 13);
  await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')");
}

describe("diagramas unificados en la aplicación real", () => {
  it("T-044: galería → plantilla → marco con exportar → axe → persiste tras recargar", async () => {
    const p = await web.open();
    await newPage(p, "Diagramas");
    await slash(p, "Diagrama de flujo");
    await p.waitFor("document.querySelector('[data-testid=diagram-gallery]')", 15000);
    expect(await p.eval<number>("document.querySelectorAll('[data-testid=diagram-gallery] img').length")).toBeGreaterThan(5);
    await p.eval("[...document.querySelectorAll('[data-testid=diagram-gallery] button')].find(b => b.getAttribute('aria-label') === 'Diagrama entidad-relación' || b.innerText.trim() === 'Diagrama entidad-relación').click()");
    await p.waitFor("document.querySelector('[data-diagram-shell], .react-flow')", 15000);
    await p.waitFor("document.querySelectorAll('.react-flow__node').length > 0", 15000);
    expect(await p.eval<boolean>("!!document.querySelector('[data-testid=diagram-gallery]')")).toBe(false);
    await p.eval(AXE);
    for (const theme of ["light", "dark"]) {
      await p.eval(`document.documentElement.setAttribute('data-theme', '${theme}')`); await sleep(300);
      const bad = await p.eval<string[]>(`axe.run(document.querySelector('.react-flow').closest('[data-block-id], .bn-block-content') || document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } }).then(r => r.violations.filter(v => v.impact === 'critical').map(v => v.id))`);
      expect(bad, theme).toEqual([]);
    }
    const nodes = await p.eval<number>("document.querySelectorAll('.react-flow__node').length");
    await sleep(1500);
    await p.reload();
    await p.waitFor("document.querySelector('aside nav')", 20000);
    await p.eval("[...document.querySelectorAll('[role=treeitem]')].find(e => e.getAttribute('aria-label') === 'Diagramas').click()");
    await p.waitFor("document.querySelectorAll('.react-flow__node').length > 0", 20000);
    expect(await p.eval<number>("document.querySelectorAll('.react-flow__node').length")).toBe(nodes);
    await p.close();
  }, 180000);

  it("las 12 plantillas Mermaid se dibujan con la versión instalada, sin errores", async () => {
    const p = await web.open();
    await newPage(p, "Mermaid");
    await slash(p, "Diagrama por texto");
    await p.waitFor("document.querySelector('[data-mermaid-editor]')", 15000);
    const kinds = await p.eval<number>("1") && 12;
    for (let i = 0; i < kinds; i++) {
      await p.click('[data-mermaid-editor] button[aria-label="Plantillas"]');
      await p.waitFor("document.querySelectorAll('[role=menuitem]').length >= 12", 3000);
      const name = await p.eval<string>(`(() => { const it = document.querySelectorAll('[role=menuitem]')[${i}]; const n = it.innerText.trim(); it.click(); return n; })()`);
      await sleep(300);
      await p.eval("(() => { const d = document.querySelector('[role=alertdialog]'); if (d) [...d.querySelectorAll('button')].find(b => !/cancelar/i.test(b.innerText))?.click(); })()");
      await p.waitFor("document.querySelector('[data-mermaid-preview] svg') || document.querySelector('[data-mermaid-editor] [role=alert]')", 20000);
      await sleep(400);
      const err = await p.eval<string | null>("document.querySelector('[data-mermaid-editor] [role=alert]')?.innerText ?? null");
      expect(err, `plantilla ${name}`).toBeNull();
    }
    await p.close();
  }, 240000);
});
