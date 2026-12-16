// Corrector ortográfico en Chrome real: subraya lo que ningún idioma conoce, el menú agrega la palabra al diccionario
// personal (persistente) y el subrayado desaparece. Con es-MX + en-US activos (predeterminado), una palabra en cualquiera es válida.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { Page } from "./cdp";
import { ensureSpace, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
beforeAll(async () => { web = await startWeb(4201, 9361); }, 120000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

const underlined = (p: Page) => p.eval<string[]>("[...document.querySelectorAll('.bn-editor .vn-misspelled')].map(e => e.textContent)");
async function rightClick(p: Page, selector: string) {
  const r = await p.eval<{ x: number; y: number }>(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  await p.send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "right", clickCount: 1 });
  await p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "right", clickCount: 1 });
}
const menuItem = (label: string) => `[...document.querySelectorAll('[role=menu] [role=menuitem]')].find(b => b.textContent.trim() === ${JSON.stringify(label)})`;

describe("corrector ortográfico (navegador real)", () => {
  it("subraya el error, ofrece sugerencias y «Agregar al diccionario» lo quita y lo recuerda", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Ortografía");
    await p.eval("document.querySelector('.bn-editor').focus()");
    await p.typeText("hola hello wrold");
    await p.waitFor("document.querySelectorAll('.bn-editor .vn-misspelled').length > 0", 30000); // el worker carga los diccionarios la primera vez
    expect(await underlined(p)).toEqual(["wrold"]); // «hola» (es) y «hello» (en) son válidas

    await rightClick(p, ".bn-editor .vn-misspelled");
    await p.waitFor("!!document.querySelector('[role=menu][aria-label^=\"Corrector ortográfico\"]')");
    expect(await p.eval<number>("document.querySelectorAll('[role=menu] [role=menuitem]').length")).toBeGreaterThan(3); // sugerencias + 3 acciones
    await p.eval(`(${menuItem("Agregar al diccionario")}).click()`);
    await p.waitFor("document.querySelectorAll('.bn-editor .vn-misspelled').length === 0", 10000);
    expect(await p.eval<string | null>("localStorage.getItem('vnote:personal_dictionary')")).toBe("wrold\n");
  }, 90000);

  it("«Ignorar todas en la página» quita el subrayado sin guardar la palabra", async () => {
    const p = await web.open();
    await p.eval("localStorage.removeItem('vnote:personal_dictionary')");
    await p.reload();
    await ensureSpace(p);
    await newPage(p, "Ignorar");
    await p.eval("document.querySelector('.bn-editor').focus()");
    await p.typeText("xqzvt");
    await p.waitFor("document.querySelectorAll('.bn-editor .vn-misspelled, .bn-editor .vn-spell-doubt').length > 0", 30000);
    await rightClick(p, ".bn-editor .vn-misspelled, .bn-editor .vn-spell-doubt");
    await p.waitFor("!!document.querySelector('[role=menu]')");
    await p.eval(`(${menuItem("Ignorar todas en la página")}).click()`);
    await p.waitFor("document.querySelectorAll('.bn-editor .vn-misspelled, .bn-editor .vn-spell-doubt').length === 0", 10000);
    expect(await p.eval<string | null>("localStorage.getItem('vnote:personal_dictionary')")).toBeNull();
  }, 90000);
});
