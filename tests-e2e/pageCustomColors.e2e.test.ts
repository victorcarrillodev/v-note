// Spec 018 §7 (T-102, RF-94..RF-96): colores propios en «Opciones de la página» (navegador real Chrome).
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { Page } from "./cdp";
import { ensureSpace, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const q = (s: string) => JSON.stringify(s);

beforeAll(async () => { web = await startWeb(4369, 9569); }, 120000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

/** Espera a que el selector exista, sea visible y reciba el clic real en su centro (`elementFromPoint`). */
async function waitClickable(p: Page, selector: string, timeout = 8000) {
  await p.waitFor(`(() => {
    const el = document.querySelector(${q(selector)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!hit && (el === hit || el.contains(hit));
  })()`, timeout);
}

/** Selecciona todo el contenido del input enfocado y escribe texto real de teclado. */
async function replaceInputText(p: Page, selector: string, text: string) {
  await waitClickable(p, selector);
  await p.click(selector);
  await p.eval(`(() => { const i = document.querySelector(${q(selector)}); i.focus(); i.select(); })()`);
  await p.key("Backspace", "Backspace", 8);
  await p.typeText(text);
}

const scopeVar = (p: Page, name: string) =>
  p.eval<string>(`document.querySelector('[data-testid=page-style-scope]').style.getPropertyValue(${q(name)})`);

describe("Opciones de la página: colores propios (Spec 018 §7, RF-94..RF-96)", () => {
  it("el popover de color queda encima del Drawer y permite crear color sólido y degradado con predefinido, hex y Escape", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Colores propios");

    // Abrir «Opciones de la página» (Drawer modal={false})
    await waitClickable(p, "[data-page-options-trigger]");
    await p.click("[data-page-options-trigger]");
    await p.waitFor("!!document.querySelector('[data-drawer][data-state=open]')");

    // Entrar en la pestaña «Míos» dentro de la sección de página
    const mineTab = "[data-section=page] [data-accent-tab=mine]";
    await waitClickable(p, mineTab);
    await p.click(mineTab);
    await p.waitFor("!!document.querySelector('[data-section=page] [data-accent-creator]')");

    // 1. Abrir ColorInput principal y verificar z-index computado y clicabilidad real sobre el Drawer
    const c1Sel = '[data-section=page] [data-accent-creator] button[aria-label="Abrir selector de color: Color"]';
    await waitClickable(p, c1Sel);
    await p.click(c1Sel);
    await p.waitFor("!!document.querySelector('[data-pop]')");
    await sleep(250);

    const layers = await p.eval<{
      drawerZ: number;
      popZ: number;
      wrapperZ: number;
      presetHit: boolean;
      hexHit: boolean;
      drawerOpen: boolean;
    }>(`(() => {
      const drawer = document.querySelector('[data-drawer]');
      const pop = document.querySelector('[data-pop]');
      const wrapper = pop?.closest('[data-radix-popper-content-wrapper]');
      const preset = pop?.querySelector('button[aria-label="#ef4444"]');
      const hex = pop?.querySelector('input[aria-label="Color en hexadecimal"]');
      const hitOf = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return !!top && (top === el || el.contains(top));
      };
      return {
        drawerZ: Number(getComputedStyle(drawer).zIndex),
        popZ: Number(getComputedStyle(pop).zIndex),
        wrapperZ: Number(getComputedStyle(wrapper).zIndex),
        presetHit: hitOf(preset),
        hexHit: hitOf(hex),
        drawerOpen: drawer?.getAttribute('data-state') === 'open',
      };
    })()`);

    expect(layers.drawerOpen).toBe(true);
    expect(layers.drawerZ).toBe(60);
    expect(layers.popZ).toBeGreaterThan(layers.drawerZ);
    expect(layers.wrapperZ).toBeGreaterThan(layers.drawerZ);
    expect(layers.presetHit).toBe(true);
    expect(layers.hexHit).toBe(true);

    // 2. Elegir un color predefinido y verificar que actualiza muestra y vista previa sin cerrar el Drawer
    await p.click('[data-pop] button[aria-label="#ef4444"]');
    await sleep(150);
    const afterPreset = await p.eval<{ drawerOpen: boolean; swatchBg: string; previewBg: string }>(`(() => ({
      drawerOpen: !!document.querySelector('[data-drawer][data-state=open]'),
      swatchBg: document.querySelector(${q(c1Sel)}).style.background,
      previewBg: document.querySelector('[data-section=page] [data-accent-preview]').style.background,
    }))()`);
    expect(afterPreset.drawerOpen).toBe(true);
    expect(afterPreset.swatchBg).toBe("rgb(239, 68, 68)");
    expect(afterPreset.previewBg).toBe("rgb(239, 68, 68)");

    // 3. Escribir un color hexadecimal SIN '#' en el campo del popover
    const hexSel = '[data-pop] input[aria-label="Color en hexadecimal"]';
    await replaceInputText(p, hexSel, "1a8cff");
    await sleep(150);
    const afterHex = await p.eval<{ drawerOpen: boolean; swatchBg: string; previewBg: string }>(`(() => ({
      drawerOpen: !!document.querySelector('[data-drawer][data-state=open]'),
      swatchBg: document.querySelector(${q(c1Sel)}).style.background,
      previewBg: document.querySelector('[data-section=page] [data-accent-preview]').style.background,
    }))()`);
    expect(afterHex.drawerOpen).toBe(true);
    expect(afterHex.swatchBg).toBe("rgb(26, 140, 255)");
    expect(afterHex.previewBg).toBe("rgb(26, 140, 255)");

    // Enter con hex válido cierra solo el popover y devuelve el foco a c1
    await p.key("Enter", "Enter", 13);
    await p.waitFor("!document.querySelector('[data-pop]')");
    await sleep(100);
    expect(await p.eval<boolean>(`document.activeElement === document.querySelector(${q(c1Sel)})`)).toBe(true);
    expect(await p.eval<boolean>("!!document.querySelector('[data-drawer][data-state=open]')")).toBe(true);

    // Guardar y usar el color sólido: se guarda y se aplica a la página, y el Drawer sigue abierto
    await p.eval(`(() => {
      const btn = [...document.querySelectorAll('[data-section=page] [data-accent-creator] button')].find(b => b.innerText.trim() === 'Guardar y usar');
      btn.setAttribute('data-e2e-save-accent', '');
    })()`);
    await waitClickable(p, "[data-e2e-save-accent]");
    await p.click("[data-e2e-save-accent]");
    await sleep(250);

    expect(await p.eval<boolean>("!!document.querySelector('[data-drawer][data-state=open]')")).toBe(true);
    expect((await scopeVar(p, "--c-accent")).toLowerCase()).toBe("#1a8cff");
    expect(await p.eval<boolean>("!!document.querySelector('[data-section=page] [data-accent=\"#1a8cff\"]')")).toBe(true);

    // 4. Activar «Degradado», cambiar primer color con predefinido y segundo con hex
    const gradLabel = "[data-section=page] [data-accent-creator] label";
    await waitClickable(p, gradLabel);
    await p.click(gradLabel);
    const c2Sel = '[data-section=page] [data-accent-creator] button[aria-label="Abrir selector de color: Segundo color"]';
    await p.waitFor(`!!document.querySelector(${q(c2Sel)})`);

    // Primer color: predefinido #f97316
    await waitClickable(p, c1Sel);
    await p.click(c1Sel);
    await p.waitFor("!!document.querySelector('[data-pop]')");
    await waitClickable(p, '[data-pop] button[aria-label="#f97316"]');
    await p.click('[data-pop] button[aria-label="#f97316"]');
    await sleep(120);

    // Cerrar popover de c1 con Escape: solo cierra el popover, mantiene el Drawer y devuelve el foco a c1
    await p.key("Escape", "Escape", 27);
    await p.waitFor("!document.querySelector('[data-pop]')");
    await sleep(100);
    const afterEsc1 = await p.eval<{ drawerOpen: boolean; focusedIsC1: boolean; tooltipCount: number }>(`(() => ({
      drawerOpen: !!document.querySelector('[data-drawer][data-state=open]'),
      focusedIsC1: document.activeElement === document.querySelector(${q(c1Sel)}),
      tooltipCount: document.querySelectorAll('[role=tooltip]').length,
    }))()`);
    expect(afterEsc1.drawerOpen).toBe(true);
    expect(afterEsc1.focusedIsC1).toBe(true);
    expect(afterEsc1.tooltipCount).toBe(0);

    // Segundo color: abrir popover, elegir predefinido y luego escribir hex con '#'
    await waitClickable(p, c2Sel);
    await p.click(c2Sel);
    await p.waitFor("!!document.querySelector('[data-pop]')");
    await waitClickable(p, '[data-pop] button[aria-label="#22c55e"]');
    await p.click('[data-pop] button[aria-label="#22c55e"]');
    await replaceInputText(p, hexSel, "#10b981");
    await sleep(120);

    // Escape desde el campo hex de c2 cierra solo el popover y devuelve el foco a c2 (RF-95)
    await p.key("Escape", "Escape", 27);
    await p.waitFor("!document.querySelector('[data-pop]')");
    await sleep(100);
    const afterEsc2 = await p.eval<{ drawerOpen: boolean; focusedIsC2: boolean; previewBg: string }>(`(() => ({
      drawerOpen: !!document.querySelector('[data-drawer][data-state=open]'),
      focusedIsC2: document.activeElement === document.querySelector(${q(c2Sel)}),
      previewBg: document.querySelector('[data-section=page] [data-accent-preview]').style.background,
    }))()`);
    expect(afterEsc2.drawerOpen).toBe(true);
    expect(afterEsc2.focusedIsC2).toBe(true);
    expect(afterEsc2.previewBg).toContain("linear-gradient");

    // Guardar y usar el degradado y comprobar que se guarda y aplica a la página
    await waitClickable(p, "[data-e2e-save-accent]");
    await p.click("[data-e2e-save-accent]");
    await sleep(250);

    expect(await p.eval<boolean>("!!document.querySelector('[data-drawer][data-state=open]')")).toBe(true);
    expect((await scopeVar(p, "--c-accent")).toLowerCase()).toBe("#f97316");
    expect((await scopeVar(p, "--c-accent-fill")).toLowerCase()).toContain("#10b981");
    expect(await p.eval<boolean>("document.querySelector('[data-testid=page-style-scope]').hasAttribute('data-accent-gradient')")).toBe(true);
    expect(await p.eval<boolean>("!!document.querySelector('[data-section=page] [data-accent=\"#f97316~#10b981\"]')")).toBe(true);
    expect(p.errors).toEqual([]);

    await p.close();
  }, 180000);
});
