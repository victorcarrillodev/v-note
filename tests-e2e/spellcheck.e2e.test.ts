// Corrector (spec 009 + spec 016): subrayados de 3 niveles, panel de revisión, «Cambiar por» y revisión de todo el espacio, en navegador real.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { clickButton, ensureSpace, goToSpellError, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4241, 9441); }, 120000);
afterAll(() => web?.stop());

const texts = (cls: string) => `[...document.querySelectorAll('.${cls}')].map(e => e.innerText)`;
const PANEL = "document.querySelector(\"section[aria-label='Revisión ortográfica']\")";

describe("corrector ortográfico (navegador real)", () => {
  it("subraya por tipo (rojo/azul/gris punteado), revisa en el panel, cambia con «Cambiar por» y revisa todo el espacio", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Prueba ortografía");
    await p.click(".bn-editor [contenteditable=true], .bn-editor");
    await p.typeText("Hola cassa decasa de de mundo. Que dices? Que bien! Creo de que si. Voy a subir arriba. git commit --amend. We deploy the service. ");
    await p.waitFor(`${texts("vn-misspelled")}.some(t => t.includes('cassa')) && ${texts("vn-misspelled")}.some(t => t.includes('decasa'))`, 30000);
    await p.waitFor(`${texts("vn-spell-question")}.some(t => t.includes('de de')) && ${texts("vn-spell-question")}.some(t => /Creo de que/.test(t)) && ${texts("vn-spell-question")}.some(t => t.includes('Que dices?')) && ${texts("vn-spell-question")}.some(t => t.includes('Que bien!'))`, 10000);
    await p.waitFor(`${texts("vn-spell-doubt")}.some(t => /subir arriba/.test(t))`, 10000);

    // Inglés y comando CLI sin backticks no deben subrayarse en rojo
    const redTexts = await p.eval<string[]>(texts("vn-misspelled"));
    expect(redTexts.some((t) => /commit|amend|deploy|service/i.test(t))).toBe(false);

    // Clic izquierdo en una palabra subrayada solo mueve el cursor (NO abre el menú)
    await p.click(".vn-misspelled");
    await sleep(200);
    expect(await p.eval<boolean>(`!!document.querySelector('[role="menu"][aria-label^="Corrector ortográfico:"]')`)).toBe(false);

    // Ctrl+. sobre la palabra subrayada SÍ abre el menú de sugerencias
    await p.key(".", "Period", 190, 2);
    await p.waitFor(`!!document.querySelector('[role="menu"][aria-label^="Corrector ortográfico:"]')`, 5000);
    await p.key("Escape", "Escape", 27);
    await p.waitFor(`!document.querySelector('[role="menu"][aria-label^="Corrector ortográfico:"]')`, 5000);

    await clickButton(p, "Ortografía");
    await p.waitFor(`!!${PANEL}`);
    expect(await p.eval<string>(`${PANEL}.innerText`)).toMatch(/\d+ de \d+/);
    // «Cambiar por» recibe el foco con la propuesta seleccionada; se escribe la propia y Enter reemplaza
    await goToSpellError(p, "cassa");
    const field = "document.getElementById([...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'Cambiar por')?.htmlFor)";
    await p.eval(`${field}.focus(); ${field}.select()`);
    await p.typeText("casita");
    await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
    await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await p.waitFor("document.querySelector('.bn-editor').innerText.includes('Hola casita decasa')", 10000);

    // Revisión de todo el espacio: la página con errores aparece en la lista
    await clickButton(p, "Revisar todo el espacio");
    await p.waitFor("!!document.querySelector(\"section[aria-label='Revisión de todo el espacio']\")", 10000);
    await p.waitFor("document.querySelector(\"section[aria-label='Revisión de todo el espacio']\").innerText.includes('Prueba ortografía')", 30000);
    await sleep(200);
  }, 120000);
});
