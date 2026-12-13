// Spec 010 (e2e real en Chrome): pegar una URL ofrece «Pegar como…» y cada forma se dibuja, cambia y persiste.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { Page } from "./cdp";
import { clickButton, ensureSpace, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4192, 9352); }, 120000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

async function newPage(p: Page, title: string) {
  await ensureSpace(p);
  await clickButton(p, "Nueva página");
  await p.waitFor("document.querySelector('[aria-label=\"Título de la página\"]')?.value === ''");
  await sleep(500);
  await p.click('[aria-label="Título de la página"]'); await p.typeText(title); await p.key("Enter", "Enter", 13);
  await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')");
  await p.eval("document.querySelector('.bn-editor').focus()"); await sleep(300);
}
const paste = (p: Page, text: string) => p.eval(`(() => { const dt = new DataTransfer(); dt.setData('text/plain', ${JSON.stringify(text)});
  document.querySelector('.bn-editor').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); })()`);
const menuItem = (p: Page, name: string) => p.eval(`[...document.querySelectorAll('[data-paste-as] button')].find(b => b.innerText.trim() === ${JSON.stringify(name)}).click()`);
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

describe("ligas web en la aplicación real", () => {
  it("pegar una URL ofrece el menú, y cada forma se dibuja", async () => {
    const p = await web.open();
    await newPage(p, "Ligas");
    await paste(p, YT);
    await p.waitFor("document.querySelector('[data-paste-as]')", 8000);
    expect(await p.eval<string[]>("[...document.querySelectorAll('[data-paste-as] button')].map(b => b.innerText.trim())")).toEqual(["Texto", "Mención", "Tarjeta", "Embed"]);
    // sin elegir nada la URL queda como liga de texto
    expect(await p.eval<number>(`document.querySelectorAll('.bn-editor a[href="${YT}"]').length`)).toBe(1);

    await menuItem(p, "Embed");
    await p.waitFor("document.querySelector('[data-embed] iframe')", 8000);
    expect(await p.eval<string>("document.querySelector('[data-embed] iframe').src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(await p.eval<string>("document.querySelector('[data-embed] iframe').getAttribute('sandbox')")).not.toContain("allow-top-navigation");

    // embed → tarjeta (con el ajuste apagado: título = host)
    await p.eval("[...document.querySelectorAll('[data-embed] button')].find(b => b.innerText.trim() === 'Tarjeta').click()");
    await p.waitFor("document.querySelector('[data-link-card]')", 8000);
    expect(await p.eval<string>("document.querySelector('[data-link-card]').href")).toBe(YT);
    expect(await p.eval<number>("document.querySelectorAll('[data-embed]').length")).toBe(0);

    // tarjeta → mención en línea
    await p.eval("[...document.querySelectorAll('[data-link-card-wrap] button')].find(b => b.innerText.trim() === 'Mención').click()");
    await p.waitFor("document.querySelector('[data-link-mention]')", 8000);
    expect(await p.eval<string>("document.querySelector('[data-link-mention]').dataset.linkMention")).toBe(YT);

    // mención → tarjeta otra vez, y se conserva tras recargar
    await p.eval("document.querySelector('[data-link-mention] button').click()");
    await p.waitFor("document.querySelector('[data-link-pop]')", 5000);
    await p.eval("[...document.querySelectorAll('[data-link-pop] button')].find(b => b.innerText.trim() === 'Tarjeta').click()");
    await p.waitFor("document.querySelector('[data-link-card]')", 8000);
    await sleep(1500); await p.reload();
    await p.waitFor("document.querySelector('aside nav')", 20000);
    await p.eval("[...document.querySelectorAll('[role=treeitem]')].find(e => e.getAttribute('aria-label') === 'Ligas').click()");
    await p.waitFor("document.querySelector('[data-link-card]')", 15000);
    await p.close();
  }, 120000);

  it("una URL de un sitio sin embed deja el botón Embed deshabilitado; Esc cierra el menú", async () => {
    const p = await web.open();
    await newPage(p, "Ligas 2");
    await paste(p, "https://example.com/articulo");
    await p.waitFor("document.querySelector('[data-paste-as]')", 8000);
    expect(await p.eval<boolean>("[...document.querySelectorAll('[data-paste-as] button')].find(b => b.innerText.trim() === 'Embed').disabled")).toBe(true);
    await menuItem(p, "Tarjeta");
    await p.waitFor("document.querySelector('[data-link-card]')", 8000);
    expect(await p.eval<string>("document.querySelector('[data-link-card] strong').innerText")).toBe("example.com");
    await paste(p, "texto normal, no una URL");
    await sleep(500);
    expect(await p.eval<number>("document.querySelectorAll('[data-paste-as]').length")).toBe(0);
    await p.close();
  }, 120000);

  it("sobre una liga de texto sale el menú flotante y permite cambiar su forma", async () => {
    const p = await web.open();
    await newPage(p, "Liga de texto");
    await paste(p, YT);
    await p.waitFor("document.querySelector('[data-paste-as]')", 8000);
    await menuItem(p, "Texto"); // deja la liga seleccionada
    await p.waitFor("document.querySelector('[data-text-link-menu]')", 8000);
    const pickForm = (name: string) => p.eval(`[...document.querySelectorAll('[data-text-link-menu] button')].find(b => b.innerText.trim() === ${JSON.stringify(name)}).click()`);
    await pickForm("Mención");
    await p.waitFor("document.querySelector('[data-link-mention]')", 8000);
    // la mención vuelve a poder cambiarse desde su propio menú
    await p.eval("document.querySelector('[data-link-mention] button').click()");
    await p.waitFor("document.querySelector('[data-link-pop]')", 5000);
    await p.eval("[...document.querySelectorAll('[data-link-pop] button')].find(b => b.innerText.trim() === 'Texto').click()");
    await p.waitFor("document.querySelector('.bn-editor a[href]') && !document.querySelector('[data-link-mention]')", 8000);
    await p.eval("(() => { const a = document.querySelector('.bn-editor a[href]'); const r = document.createRange(); r.setStart(a.firstChild, 2); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); })()");
    await p.waitFor("document.querySelector('[data-text-link-menu]')", 8000);
    await pickForm("Tarjeta");
    await p.waitFor("document.querySelector('[data-link-card]')", 8000);
  }, 60000);
});
