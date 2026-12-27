// Arnés común de los e2e de la versión web: construye la app, la sirve y abre Chrome por CDP.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { Page, launchChrome } from "./cdp";

const WEB = resolve(__dirname, "../apps/web");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type Web = { url: string; open(query?: string): Promise<Page>; grant(permissions: string[]): Promise<void>; /** Cierra todas las pestañas abiertas (también tras un fallo: una pestaña olvidada retiene la base en OPFS). */ closeAll(): Promise<void>; stop(): void };

export async function startWeb(serverPort: number, cdpPort: number): Promise<Web> {
  execFileSync("bunx", ["vite", "build"], { cwd: WEB, stdio: "ignore" });
  const url = `http://localhost:${serverPort}/`;
  const server: ChildProcess = spawn("bunx", ["vite", "preview", "--port", String(serverPort), "--strictPort"], { cwd: WEB, stdio: "ignore", detached: true });
  for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await sleep(200); } }
  const chrome = await launchChrome(cdpPort);
  const pages: Page[] = [];
  return {
    url,
    open: async (query = "") => { const p = await Page.open(cdpPort, url + query); pages.push(p); return p; },
    grant: (permissions) => Page.grant(cdpPort, url.replace(/\/$/, ""), permissions),
    closeAll: async () => { for (const p of pages.splice(0)) await p.close().catch(() => {}); },
    stop: () => {
      chrome.stop();
      try { if (server.pid) process.kill(-server.pid, "SIGKILL"); } catch { /* ya terminó */ } // el grupo entero: bunx lanza a vite como proceso hijo
    },
  };
}

/** Campo «Nombre del espacio»: el rediseño usa una etiqueta visible en lugar de aria-label. */
const SPACE_INPUT_EXPR = `(() => { const l = [...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'Nombre del espacio'); return l && document.getElementById(l.htmlFor); })()`;
export const clickButton = (p: Page, text: string) => p.eval(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(text)} || b.getAttribute('aria-label') === ${JSON.stringify(text)}).click()`);
/** Escribe en un campo o elige una opción de un `Dropdown` (menú propio de la app: se abre con un clic y se pulsa la opción por su valor). */
export async function setValue(p: Page, selector: string, value: string): Promise<void> {
  const dropdown = await p.eval<boolean>(`document.querySelector(${JSON.stringify(selector)})?.getAttribute('role') === 'combobox'`);
  if (dropdown) {
    await p.eval(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'center', inline: 'center' })`);
    await new Promise((r) => setTimeout(r, 400)); // el panel puede estar deslizándose
    await p.click(selector);
    const option = `[role=menuitemradio][data-value=${JSON.stringify(value)}]`;
    await p.waitFor(`!!document.querySelector(${JSON.stringify(option)})`);
    await p.eval(`document.querySelector(${JSON.stringify(option)}).scrollIntoView({ block: 'nearest' })`); // las últimas opciones pueden quedar fuera de la ventana
    await new Promise((r) => setTimeout(r, 150));
    await p.click(option);
    await p.waitFor(`!document.querySelector('[role=menuitemradio]')`);
    return;
  }
  await p.eval(`(() => { const i = document.querySelector(${JSON.stringify(selector)}); const proto = i instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; const set = Object.getOwnPropertyDescriptor(proto, 'value').set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
}

/** Crea el espacio si es el primer inicio y espera la barra lateral. */
export async function ensureSpace(p: Page, name = "Personal") {
  const localBtnExpr = `[...document.querySelectorAll('button')].find(b => b.textContent?.toLowerCase().includes('solo en este equipo'))`;
  await p.waitFor(`!!${SPACE_INPUT_EXPR} || !!${localBtnExpr} || document.querySelector('aside nav')`, 20000);
  if (await p.eval<boolean>(`!!${localBtnExpr}`)) {
    await p.eval(`(${localBtnExpr}).click()`);
    await p.waitFor("document.querySelector('aside nav')", 20000);
    // El recorrido de bienvenida (spec 012) sale un momento DESPUÉS de la barra lateral: sin esperarlo se queda abierto tapando la esquina inferior derecha.
    const skipExpr = `[...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Omitir')`;
    await p.waitFor(skipExpr, 20000);
    await p.eval(`${skipExpr}.click()`);
    await p.waitFor(`!${skipExpr}`, 5000);
  } else if (await p.eval<boolean>(`!!${SPACE_INPUT_EXPR}`)) {
    await p.eval(`(() => { const i = ${SPACE_INPUT_EXPR}; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(name)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(300);
    await clickButton(p, "Crear espacio");
  }
  await p.waitFor("document.querySelector('aside nav')", 20000);
}

/** Crea una página con ese título y espera al editor. */
export async function newPage(p: Page, title: string) {
  await clickButton(p, "Nueva página");
  await p.waitFor("document.querySelector('[aria-label=\"Título de la página\"]')?.value === ''");
  await sleep(500); // el título se vuelve a montar al abrir la página: sin pausa se pierde lo escrito
  await p.click('[aria-label="Título de la página"]'); await p.typeText(title); await p.key("Enter", "Enter", 13);
  await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')");
  await sleep(300);
}
export const openFromTree = async (p: Page, title: string) => {
  await p.waitFor(`[...document.querySelectorAll('[role=treeitem]')].some(e => e.getAttribute('aria-label') === ${JSON.stringify(title)})`, 15000);
  await sleep(500); // la barra lateral aún se monta tras recargar: un clic inmediato se pierde
  await p.eval(`[...document.querySelectorAll('[role=treeitem]')].find(e => e.getAttribute('aria-label') === ${JSON.stringify(title)}).click()`);
  await p.waitFor(`document.querySelector('[aria-label="Título de la página"]')?.value === ${JSON.stringify(title)}`, 10000);
  await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')");
  await sleep(300);
};
/** Escribe `trigger` + `query` en el editor y elige el primer resultado del menú. */
export async function mention(p: Page, trigger: "@" | "[[", query: string) {
  await p.eval("document.querySelector('.bn-editor').focus()");
  await p.eval("(() => { const e = document.querySelector('.bn-editor'); const r = document.createRange(); r.selectNodeContents(e.lastElementChild ?? e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()");
  for (const ch of trigger) { await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); }
  await sleep(400); await p.typeText(query); await sleep(600);
  await p.key("Enter", "Enter", 13); await sleep(500);
}

/** Con la revisión ortográfica abierta, avanza con «Siguiente error» hasta la tarjeta de `word`. */
export async function goToSpellError(p: Page, word: string) {
  const card = `document.querySelector("section[aria-label='Revisión ortográfica'] strong")?.innerText`;
  await p.waitFor(`!!${card}`, 10000);
  const total = await p.eval<number>(`Number(/\\d+ de (\\d+)/.exec(document.querySelector("section[aria-label='Revisión ortográfica']").innerText)[1])`);
  for (let i = 0; i < total; i++) {
    if (await p.eval<boolean>(`${card} === ${JSON.stringify(word)}`)) return;
    await clickButton(p, "Siguiente error");
    await sleep(200);
  }
  throw new Error(`«${word}» no está entre los ${total} errores del panel`);
}

/** Clic REAL (ratón) en una pestaña por su texto: las pestañas de Radix se activan con el botón del ratón, no con `element.click()`. */
export async function clickTab(p: Page, text: string) {
  // un panel que se desliza al abrirse deja la pestaña a mitad de camino: se espera a que sea ella la que recibe el clic
  await p.waitFor(`(() => { const t = [...document.querySelectorAll('[role=tab]')].find(t => t.innerText.trim() === ${JSON.stringify(text)}); if (!t) return false; const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!e && t.contains(e); })()`, 5000);
  await p.eval(`(() => { const t = [...document.querySelectorAll('[role=tab]')].find(t => t.innerText.trim() === ${JSON.stringify(text)}); t.setAttribute('data-e2e-tab', ''); })()`);
  await p.click("[data-e2e-tab]");
  await p.eval("document.querySelector('[data-e2e-tab]')?.removeAttribute('data-e2e-tab')");
}

/** Valor de la opción con ese texto en un `Dropdown` (equivale a buscar en `select.options`): abre el menú, lo lee y lo cierra con Escape. */
export async function optionValue(p: Page, selector: string, label: string): Promise<string> {
  await p.click(selector);
  await p.waitFor("!!document.querySelector('[role=menuitemradio]')");
  const value = await p.eval<string>(`[...document.querySelectorAll('[role=menuitemradio]')].find(o => o.textContent.trim() === ${JSON.stringify(label)}).getAttribute('data-value')`);
  await p.key("Escape", "Escape", 27);
  await p.waitFor("!document.querySelector('[role=menuitemradio]')");
  return value;
}

/** Un bloque «Diagrama» vacío abre la galería (spec 017): elige «Lienzo en blanco» para obtener el lienzo libre. */
export async function blankDiagram(p: Page): Promise<void> {
  await p.waitFor("document.querySelector('[data-testid=diagram-gallery]')", 10000);
  await p.eval("[...document.querySelectorAll('[data-testid=diagram-gallery] button')].find(b => b.innerText.trim() === 'Lienzo en blanco').click()");
  await p.waitFor("document.querySelector('[data-testid=diagram] .react-flow')", 10000);
  await new Promise((r) => setTimeout(r, 1200)); // el lienzo recién montado aún no mide su tamaño
}
