// T-078 (spec 008, e2e real en Chrome): insertar una gráfica, dibujo, axe en claro/oscuro y persistencia tras recargar.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Page } from "./cdp";
import { clickButton, ensureSpace, startWeb, type Web } from "./webHarness";

const AXE = readFileSync(resolve(__dirname, "../node_modules/axe-core/axe.min.js"), "utf8");
let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4191, 9351); }, 120000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

async function insertChart(p: Page) {
  await ensureSpace(p);
  await clickButton(p, "Nueva página");
  await p.waitFor("document.querySelector('[aria-label=\"Título de la página\"]')?.value === ''");
  await sleep(500);
  await p.click('[aria-label="Título de la página"]'); await p.typeText("Gráficas"); await p.key("Enter", "Enter", 13);
  await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')");
  await p.eval("document.querySelector('.bn-editor').focus()"); await sleep(300);
  await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "/", text: "/" }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "/" });
  await sleep(400); await p.typeText("barras"); await sleep(500); await p.key("Enter", "Enter", 13);
  await p.waitFor("document.querySelector('[data-chart-block]')", 15000);
}
const violations = (p: Page) => p.eval<{ id: string; impact: string; n: string[] }[]>(
  `axe.run(document.querySelector('[data-chart-block]'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }).then(r => r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => ({ id: v.id, impact: v.impact, n: v.nodes.map(n => n.html.slice(0, 200)) })))`);

describe("gráficas en la aplicación real", () => {
  it("T-078: inserta, dibuja, pasa axe en claro y oscuro y persiste tras recargar", async () => {
    const p = await web.open();
    await insertChart(p);
    expect(await p.eval<string>("document.querySelector('[data-chart-block]').dataset.chartType")).toBe("column");
    await p.waitFor("document.querySelectorAll('[data-chart-block] svg rect, [data-chart-block] svg path').length > 3", 10000);
    await p.eval(AXE);
    for (const theme of ["light", "dark"]) {
      await p.eval(`document.documentElement.setAttribute('data-theme', '${theme}')`); await sleep(300);
      expect(await violations(p), theme).toEqual([]);
    }
    await sleep(1500); // deja que el guardado diferido escriba la página
    await p.reload();
    await p.waitFor("document.querySelector('aside nav')", 20000);
    await p.eval("[...document.querySelectorAll('[role=treeitem]')].find(e => e.getAttribute('aria-label') === 'Gráficas').click()");
    await p.waitFor("document.querySelector('[data-chart-block]')", 20000);
    expect(await p.eval<string>("document.querySelector('[data-chart-block]').dataset.chartType")).toBe("column");
    await p.close();
  }, 120000);
});
