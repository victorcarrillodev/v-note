// Clic derecho en la barra lateral: menú con acciones de la página; «Mover a la papelera» la retira y se puede deshacer.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { clickButton, ensureSpace, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4201, 9361); }, 120000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

describe("menú contextual del árbol de páginas", () => {
  it("clic derecho abre el menú; Mover a la papelera retira la página y Deshacer la devuelve", async () => {
    const p = await web.open();
    await ensureSpace(p); await newPage(p, "Para borrar");
    const row = `[role=treeitem][aria-label="Para borrar"]`;
    await p.waitFor(`document.querySelector('${row}')`, 10000);
    const r = await p.eval<{ x: number; y: number }>(`(() => { const b = document.querySelector('${row}').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    await p.send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "right", clickCount: 1 });
    await p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "right", clickCount: 1 });
    await p.waitFor("document.querySelector('[role=menu]')", 5000);
    const items = await p.eval<string[]>("[...document.querySelectorAll('[role=menuitem]')].map(e => e.innerText.trim())");
    expect(items).toContain("Mover a la papelera");
    expect(items).toContain("Nueva subpágina");
    await p.eval("[...document.querySelectorAll('[role=menuitem]')].find(e => e.innerText.trim() === 'Mover a la papelera').click()");
    await p.waitFor(`!document.querySelector('${row}')`, 8000);
    await p.waitFor("document.body.innerText.includes('Página movida a la papelera')", 5000);
    await clickButton(p, "Deshacer"); await sleep(500);
    await p.waitFor(`document.querySelector('${row}')`, 8000);
  }, 120000);
});
