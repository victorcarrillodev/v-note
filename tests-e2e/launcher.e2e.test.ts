// E2E en Chrome real (motor Blink, equivalente a WebView2 en Windows) para el lanzador minimalista (RF-1 a RF-7).
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { ensureSpace, startWeb, type Web } from "./webHarness";
import type { Page } from "./cdp";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const q = (s: string) => JSON.stringify(s);

beforeAll(async () => { web = await startWeb(4381, 9581); }, 180_000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

async function goToLauncher(p: Page) {
  await p.reload();
  await p.waitFor("document.querySelector('aside nav')", 20_000);
  await p.waitFor("document.querySelector('main h1') && document.querySelector('main [role=group][aria-label=\"Acciones rápidas\"]')", 20_000);
  await sleep(300);
}

async function clickLauncherAction(p: Page, label: string) {
  await p.waitFor(
    `[...document.querySelectorAll('main [role=group][aria-label="Acciones rápidas"] button')].some(b => b.innerText.trim() === ${q(label)})`,
    10_000,
  );
  await p.eval(
    `[...document.querySelectorAll('main [role=group][aria-label="Acciones rápidas"] button')].find(b => b.innerText.trim() === ${q(label)}).click()`,
  );
}

async function dispatchAltGr(p: Page, selector: string, key: string, code: string) {
  return p.eval<boolean>(`(() => {
    const el = document.querySelector(${q(selector)}) ?? document.activeElement ?? document.body;
    const ev = new KeyboardEvent('keydown', { key: ${q(key)}, code: ${q(code)}, ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'getModifierState', { value: (k) => k === 'AltGraph' });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  })()`);
}

describe("Lanzador minimalista — E2E en navegador real (Blink/WebView2)", () => {
  it("RF-1, RF-3, RF-4, RF-5 y RF-7: muestra el lanzador con atajos Ctrl+… (sin ⌘), crea página estilo Windows y la reabre desde Recientes tras recargar", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await goToLauncher(p);

    const summary = await p.eval<{
      heading: string;
      searchText: string;
      actions: string[];
      footerText: string;
      mainText: string;
    }>(`(() => {
      const main = document.querySelector('main');
      const heading = main.querySelector('h1')?.innerText?.trim() ?? '';
      const searchBtn = [...main.querySelectorAll('button')].find(b => b.innerText.includes('Buscar páginas o comandos'));
      const actions = [...main.querySelectorAll('[role=group][aria-label="Acciones rápidas"] button')].map(b => b.innerText.trim());
      const footerText = main.querySelector('footer')?.innerText ?? '';
      return { heading, searchText: searchBtn?.innerText ?? '', actions, footerText, mainText: main.innerText };
    })()`);

    expect(summary.heading.length).toBeGreaterThan(0);
    expect(summary.searchText).toContain("Ctrl+K");
    expect(summary.searchText).not.toContain("⌘");
    expect(summary.actions).toEqual(expect.arrayContaining(["Nueva página", "Nueva base de datos", "Nuevo tablero"]));
    expect(summary.footerText).toContain("Ctrl+K");
    expect(summary.footerText).toContain("Ctrl+Alt+N");
    expect(summary.footerText).toMatch(/Ctrl\+(Mayús|Shift)\+F/);
    expect(summary.mainText).not.toContain("⌘");

    // Crear página desde el lanzador y ponerle un título estilo ruta de Windows
    const winTitle = "C:\\Apuntes\\red.md";
    await clickLauncherAction(p, "Nueva página");
    await p.waitFor("document.querySelector('[aria-label=\"Título de la página\"]')?.value === ''", 15_000);
    await sleep(500);
    await p.click('[aria-label="Título de la página"]');
    await p.typeText(winTitle);
    await p.key("Enter", "Enter", 13);
    await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')", 15_000);
    await sleep(700);

    // Recargar para volver al lanzador y comprobar que aparece en «Recientes» y se abre al hacer clic
    await goToLauncher(p);
    await p.waitFor(
      `[...document.querySelectorAll('main section ul button')].some(b => b.innerText.includes(${q(winTitle)}))`,
      15_000,
    );
    await p.eval(
      `[...document.querySelectorAll('main section ul button')].find(b => b.innerText.includes(${q(winTitle)})).click()`,
    );
    await p.waitFor(`document.querySelector('[aria-label="Título de la página"]')?.value === ${q(winTitle)}`, 15_000);
    await p.waitFor("document.querySelector('.bn-editor[contenteditable=true]')", 15_000);
    expect(p.errors).toEqual([]);
  }, 120_000);

  it("RF-3: «Nueva base de datos» y «Nuevo tablero» desde el lanzador crean y abren cada tipo", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await goToLauncher(p);

    await clickLauncherAction(p, "Nueva base de datos");
    await p.waitFor("[...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'Nueva fila')", 15_000);

    await goToLauncher(p);
    await clickLauncherAction(p, "Nuevo tablero");
    await p.waitFor("document.querySelector('section[role=group][aria-label=\"Por hacer\"]')", 15_000);
    expect(p.errors).toEqual([]);
  }, 120_000);

  it("RF-2 y RF-7: el buscador rápido abre la paleta y AltGr (teclado español Windows) no abre la paleta ni crea páginas", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await goToLauncher(p);

    // Disparador de búsqueda abre la paleta de comandos
    await p.eval(
      `[...document.querySelectorAll('main button')].find(b => b.innerText.includes('Buscar páginas o comandos')).click()`,
    );
    await p.waitFor("!!document.querySelector('[cmdk-input]')", 10_000);
    await p.key("Escape", "Escape", 27);
    await p.waitFor("!document.querySelector('[cmdk-input]')", 5_000);

    // AltGr en Windows (ctrlKey + altKey + getModifierState('AltGraph')) no debe disparar paleta ni nueva página
    expect(await dispatchAltGr(p, "main", "@", "Digit2")).toBe(false);
    expect(await dispatchAltGr(p, "main", "\\", "Backslash")).toBe(false);
    expect(await dispatchAltGr(p, "main", "k", "KeyK")).toBe(false);
    expect(await dispatchAltGr(p, "main", "n", "KeyN")).toBe(false);
    await sleep(300);

    expect(await p.eval<boolean>("!!document.querySelector('[cmdk-input]')")).toBe(false);
    expect(await p.eval<boolean>("!!document.querySelector('[aria-label=\"Título de la página\"]')")).toBe(false);
    expect(await p.eval<boolean>("!!document.querySelector('main h1')")).toBe(true);
    expect(p.errors).toEqual([]);
  }, 120_000);
});
