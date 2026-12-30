// Compatibilidad con Windows de la Spec 018 (§1–§8) verificada en Chrome real (motor Blink, igual que WebView2).
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { clickButton, ensureSpace, goToSpellError, newPage, openFromTree, startWeb, type Web } from "./webHarness";
import type { Page } from "./cdp";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const q = (s: string) => JSON.stringify(s);

beforeAll(async () => { web = await startWeb(4379, 9579); }, 180_000);
afterAll(() => web?.stop());
afterEach(async () => { await web?.closeAll(); });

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

async function insertSlash(p: Page, query: string) {
  await p.click(".bn-editor");
  await p.typeText("/");
  await sleep(300);
  await p.typeText(query);
  await sleep(600);
  await p.key("Enter", "Enter", 13);
  await sleep(700);
}

async function dispatchAltGr(p: Page, selector: string, key: string, code: string) {
  return p.eval<boolean>(`(() => {
    const el = document.querySelector(${q(selector)}) ?? document.activeElement;
    const ev = new KeyboardEvent('keydown', { key: ${q(key)}, code: ${q(code)}, ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'getModifierState', { value: (k) => k === 'AltGraph' });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  })()`);
}

describe("Compatibilidad Windows — Spec 018 en navegador real (Blink/WebView2)", () => {
  it("§1 AltGr: en «Cambiar por» y en el editor, AltGr (Ctrl+Alt en Windows) no pierde el foco ni dispara atajos", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Windows AltGr");
    await p.click(".bn-editor");
    await p.typeText("Hola cassa mundo. ");
    await p.waitFor(`[...document.querySelectorAll('.bn-editor .vn-misspelled')].some(e => e.textContent === 'cassa')`, 30_000);

    // AltGr+\ en el editor no debe colapsar la barra lateral (Ctrl+\)
    const sidebarBefore = await p.eval<boolean>(`getComputedStyle(document.querySelector('#barra-lateral')).visibility === 'visible'`);
    expect(sidebarBefore).toBe(true);
    expect(await dispatchAltGr(p, ".bn-editor", "\\", "Backslash")).toBe(false);
    await sleep(150);
    expect(await p.eval<boolean>(`getComputedStyle(document.querySelector('#barra-lateral')).visibility === 'visible'`)).toBe(true);

    // Abrir corrector y probar AltGr+Enter en «Cambiar por» (no debe disparar «Cambiar todas»)
    await clickButton(p, "Ortografía");
    await goToSpellError(p, "cassa");
    const fieldExpr = `document.getElementById([...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'Cambiar por')?.htmlFor)`;
    await p.waitFor(`!!${fieldExpr}`, 10_000);
    await p.eval(`${fieldExpr}.setAttribute('data-win-field', '')`);
    await p.click("[data-win-field]");
    await p.eval(`${fieldExpr}.select()`);
    await p.typeText("casa@#[]");
    expect(await dispatchAltGr(p, "[data-win-field]", "Enter", "Enter")).toBe(false);
    expect(await p.eval<string>(`${fieldExpr}.value`)).toBe("casa@#[]");
    expect(await p.eval<boolean>(`document.activeElement === ${fieldExpr}`)).toBe(true);
    expect(await p.eval<string>(`document.querySelector('.bn-editor').innerText.trim()`)).toBe("Hola cassa mundo.");
    expect(p.errors).toEqual([]);
  }, 90_000);

  it("§2 y §4 CRLF + descarga segura NTFS: pegar texto con \\r\\n en bloque de código lo normaliza a \\n y descargar limpia nombres reservados", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Windows Código");
    await insertSlash(p, "Código");

    // Pegar texto con saltos CRLF típicos de Windows (con el cursor dentro del bloque de código)
    await p.eval(`(() => {
      const ed = document.querySelector('.bn-editor');
      ed.focus();
      const code = document.querySelector('[data-code-content]');
      const r = document.createRange();
      r.selectNodeContents(code);
      r.collapse(true);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      const dt = new DataTransfer();
      dt.setData('text/plain', 'console.log("uno")\\r\\nconsole.log("dos")\\r\\n');
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      ed.dispatchEvent(ev);
    })()`);
    await sleep(400);
    const codeText = await p.eval<string>(`document.querySelector('[data-code-content]').textContent`);
    expect(codeText).not.toContain("\r");
    expect(codeText).toContain('console.log("uno")\nconsole.log("dos")');

    // Configurar archivo con nombre reservado de Windows (con.js) y comprobar descarga saneada
    await p.eval(`(() => {
      const { view } = document.querySelector('.bn-editor').editor;
      const tr = view.state.tr;
      view.state.doc.descendants((node, pos) => {
        if (node.type.name === 'codeBlock') tr.setNodeMarkup(pos, undefined, { ...node.attrs, file: 'con.js', language: 'javascript' });
      });
      view.dispatch(tr);
      window.__dlNames = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.__dlNames.push(this.download);
        return origClick.call(this);
      };
    })()`);
    await sleep(300);

    // Ejecutar archivo completo y comprobar salida limpia
    await p.eval(`[...document.querySelectorAll('[data-code-block] button')].find(b => b.innerText.trim() === 'Ejecutar').click()`);
    await p.waitFor(`!!document.querySelector('[data-code-block] [data-run-output]')`, 30_000);
    const out = await p.eval<string>(`document.querySelector('[data-code-block] [data-run-output]').innerText`);
    expect(out).toContain("uno");
    expect(out).toContain("dos");

    // Descargar archivo desde el menú de ejecución (clic real de ratón para Radix Menu) y verificar saneamiento NTFS
    const arrowSel = '[data-code-block] button[aria-label="Opciones de ejecución"]';
    await waitClickable(p, arrowSel);
    await p.click(arrowSel);
    await p.waitFor(`[...document.querySelectorAll('[role=menuitem]')].some(m => m.innerText.trim() === 'Descargar archivo')`, 5_000);
    await p.eval(`[...document.querySelectorAll('[role=menuitem]')].find(m => m.innerText.trim() === 'Descargar archivo').click()`);
    await p.waitFor(`window.__dlNames.length > 0`, 5_000);
    expect(await p.eval<string[]>(`window.__dlNames`)).toEqual(["_con.js"]);
    expect(p.errors).toEqual([]);
  }, 90_000);

  it("§5 Columnas: redimensionar con teclado, AltGr+Z no deshace y el ancho persiste tras recargar", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Windows Columnas");
    await insertSlash(p, "2 columnas");
    await p.waitFor(`!!document.querySelector('.vn-column-row [role=separator]')`, 10_000);

    const widths = () => p.eval<number[]>(`(() => {
      const cols = [...document.querySelectorAll('.vn-columns .vn-column')];
      const rs = cols.map(c => c.getBoundingClientRect().width);
      const sum = rs.reduce((a, b) => a + b, 0);
      return rs.map(w => Math.round((w / sum) * 100));
    })()`);

    const before = await widths();
    expect(before[0]).toBeGreaterThanOrEqual(48);
    expect(before[0]).toBeLessThanOrEqual(52);

    await p.eval(`document.querySelector('.vn-column-row [role=separator]').focus()`);
    await p.key("ArrowRight", "ArrowRight", 39, 8); // Shift+ArrowRight (+5%)
    await sleep(300);
    const after = await widths();
    expect(after[0]).toBeGreaterThan(before[0]!);

    // AltGr+Z sobre el separador no debe deshacer el cambio de ancho
    expect(await dispatchAltGr(p, ".vn-column-row [role=separator]", "z", "KeyZ")).toBe(false);
    await sleep(1200);
    expect(await widths()).toEqual(after);

    await p.reload();
    await ensureSpace(p);
    await openFromTree(p, "Windows Columnas");
    await p.waitFor(`!!document.querySelector('.vn-column-row [role=separator]')`, 10_000);
    await sleep(300);
    expect(await widths()).toEqual(after);
    expect(p.errors).toEqual([]);
  }, 90_000);

  it("§7 Colores propios en Drawer: popover encima del Drawer acepta hex sin '#' y guarda el color sin cerrar", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await newPage(p, "Windows Color");

    await waitClickable(p, "[data-page-options-trigger]");
    await p.click("[data-page-options-trigger]");
    await p.waitFor(`!!document.querySelector('[data-drawer][data-state=open]')`, 10_000);
    await sleep(400);
    await waitClickable(p, "[data-section=page] [data-accent-tab=mine]");
    await p.click("[data-section=page] [data-accent-tab=mine]");
    await p.waitFor(`!!document.querySelector('[data-section=page] [data-accent-creator]')`, 10_000);

    const c1Sel = '[data-section=page] [data-accent-creator] button[aria-label="Abrir selector de color: Color"]';
    await waitClickable(p, c1Sel);
    await p.click(c1Sel);
    await p.waitFor(`!!document.querySelector('[data-pop]')`, 5_000);
    await sleep(250);

    const topCheck = await p.eval<{ ok: boolean; popZ: number; drawerZ: number }>(`(() => {
      const d = document.querySelector('[data-drawer]');
      const pop = document.querySelector('[data-pop]');
      const r = pop.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { ok: !!top && pop.contains(top), popZ: Number(getComputedStyle(pop).zIndex), drawerZ: Number(getComputedStyle(d).zIndex) };
    })()`);
    expect(topCheck.ok).toBe(true);
    expect(topCheck.popZ).toBeGreaterThan(topCheck.drawerZ);

    const hexSel = '[data-pop] input[aria-label="Color en hexadecimal"]';
    await p.click(hexSel);
    await p.eval(`(() => { const i = document.querySelector(${q(hexSel)}); i.focus(); i.select(); })()`);
    await p.key("Backspace", "Backspace", 8);
    await p.typeText("12ab34");
    await sleep(150);
    expect(await p.eval<string>(`document.querySelector(${q(c1Sel)}).style.background`)).toBe("rgb(18, 171, 52)");
    expect(await p.eval<boolean>(`!!document.querySelector('[data-drawer][data-state=open]')`)).toBe(true);

    // Escape cierra solo el popover de color y deja abierto el Drawer
    await p.key("Escape", "Escape", 27);
    await p.waitFor(`!document.querySelector('[data-pop]')`, 5_000);
    expect(await p.eval<boolean>(`!!document.querySelector('[data-drawer][data-state=open]')`)).toBe(true);
    await p.eval(`[...document.querySelectorAll('[data-section=page] button')].find(b => b.innerText.trim() === 'Guardar y usar').click()`);
    await sleep(200);
    expect(p.errors).toEqual([]);
  }, 90_000);
});
