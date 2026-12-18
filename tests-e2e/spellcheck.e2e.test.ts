// Corrector (spec 009): subrayados por tipo, panel de revisión, «Cambiar por» y revisión de todo el espacio, en navegador real.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { clickButton, ensureSpace, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4241, 9441); }, 120000);
afterAll(() => web?.stop());

const texts = (cls: string) => `[...document.querySelectorAll('.${cls}')].map(e => e.innerText)`;
const PANEL = "document.querySelector(\"section[aria-label='Revisión ortográfica']\")";

describe("corrector ortográfico (navegador real)", () => {
  it("subraya por tipo, revisa en el panel, cambia con «Cambiar por» y revisa todo el espacio", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Prueba ortografía");
    await p.click(".bn-editor [contenteditable=true], .bn-editor");
    await p.typeText("Hola cassa decasa de de mundo. Que dices? Que bien! Creo de que si.");
    await p.waitFor(`${texts("vn-misspelled")}.some(t => t.includes('cassa'))`, 30000);
    await p.waitFor(`${texts("vn-spell-doubt")}.some(t => t.includes('decasa')) && ${texts("vn-spell-doubt")}.some(t => t.includes('de de')) && ${texts("vn-spell-doubt")}.some(t => /Creo de que/.test(t))`);
    await p.waitFor(`${texts("vn-spell-question")}.some(t => t.includes('Que dices?')) && ${texts("vn-spell-question")}.some(t => t.includes('Que bien!'))`);

    await clickButton(p, "Ortografía");
    await p.waitFor(`!!${PANEL}`);
    expect(await p.eval<string>(`${PANEL}.innerText`)).toMatch(/Todas \d+/);
    // «Cambiar por» trae la primera sugerencia; se escribe la propia y Enter reemplaza
    await clickButton(p, "Ir al error «cassa»");
    await p.waitFor("!!document.querySelector('input[aria-label=\"Cambiar por\"], label')");
    await p.eval(`(() => { const l = [...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'Cambiar por'); const i = document.getElementById(l.htmlFor); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'casa'); i.dispatchEvent(new Event('input', { bubbles: true })); i.form.requestSubmit(); })()`);
    await p.waitFor("document.querySelector('.bn-editor').innerText.includes('Hola casa')", 10000);

    // Revisión de todo el espacio: la página con errores aparece en la lista
    await clickButton(p, "Revisar todo el espacio");
    await p.waitFor("!!document.querySelector(\"section[aria-label='Revisión de todo el espacio']\")", 10000);
    await p.waitFor("document.querySelector(\"section[aria-label='Revisión de todo el espacio']\").innerText.includes('Prueba ortografía')", 30000);
    await sleep(200);
  }, 120000);
});
