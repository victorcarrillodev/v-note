// Spec 011 (T-011): regresión visual de pantallas clave de la app web, en claro y oscuro (1280 x 800).
// Mismo método que catalogShots (comparación por canvas en Chrome, referencias en __shots__/). Con E2E_UPDATE_SHOTS=1 reescribe las referencias.
// Determinismo: contenido fijo, sin animaciones ni cursor, y se ocultan las marcas de tiempo («guardado», «editado hace…») y los avisos.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Page } from "./cdp";
import { ensureSpace, newPage, startWeb, type Web } from "./webHarness";
import { checkShot } from "./shotCompare";

let web: Web, p: Page;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clickText = (text: string) => p.eval(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(text)}).click()`);
/** Escribe con teclas reales (no `insertText`): así se activan los atajos de markdown del editor («# », «- », «[] »). */
const typeKeys = async (t: string) => { for (const ch of t) { await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); } };
const enter = () => p.key("Enter", "Enter", 13);
const FREEZE = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important} [role=status],[data-toast-viewport],time{visibility:hidden!important}";

beforeAll(async () => {
  web = await startWeb(4203, 9363);
  p = await web.open();
  await p.send("Network.enable");
  await p.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await p.eval(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(FREEZE)}; document.head.appendChild(s); })()`);
}, 240000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });

const failures: string[] = [];
/** Captura la ventana completa en claro y oscuro (el tema se cambia en el propio documento: el estado de la app no se toca). */
async function shot(name: string) {
  await p.eval("document.fonts.ready.then(() => true)");
  await sleep(500);
  for (const theme of ["light", "dark"] as const) {
    await p.eval(`document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`);
    await sleep(150);
    const data = (await p.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1280, height: 800, scale: 1 } })).data as string;
    const fail = await checkShot(p, `app-${name}-${theme}`, data);
    if (fail) failures.push(fail);
  }
  await p.eval("document.documentElement.setAttribute('data-theme', 'light')");
}

describe("pantallas clave de la app", () => {
  it("se ven igual que sus referencias, en claro y oscuro", async () => {
    await p.waitFor("document.querySelector('input') || document.querySelector('aside nav')", 30000);
    await shot("primer-inicio");

    await ensureSpace(p, "Personal");
    await sleep(500);
    await shot("espacio-vacio");

    await newPage(p, "Apuntes de redes");
    await p.eval("document.querySelector('.bn-editor').focus()"); await sleep(300);
    await typeKeys("# Capas del modelo OSI"); await enter();
    await typeKeys("Siete capas, de la física a la aplicación."); await enter();
    await typeKeys("- Física"); await enter(); await typeKeys("Enlace de datos"); await enter(); await enter();
    await typeKeys("[] Repasar TCP"); await enter();
    await sleep(500);
    await p.eval("document.activeElement?.blur()");
    await shot("pagina-con-bloques");

    await clickText("Ajustes");
    await p.waitFor("document.querySelector('[role=combobox]')", 15000);
    await sleep(600);
    await shot("ajustes");
    await p.key("Escape", "Escape", 27); await sleep(500);

    await clickText("Nueva base de datos");
    await p.waitFor("document.querySelector('[role=table]')", 15000);
    await sleep(600);
    await shot("base-de-datos-tabla");

    await p.eval("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))");
    await p.waitFor("document.querySelector('[cmdk-input]')", 10000);
    await sleep(500);
    await shot("paleta-de-comandos");
    await p.key("Escape", "Escape", 27); await sleep(400);

    await clickText("Respaldo");
    await p.waitFor("document.body.innerText.includes('Respaldo unificado')", 15000);
    await sleep(600);
    await shot("respaldo");

    await clickText("Etiquetas");
    await sleep(800);
    await shot("etiquetas");

    await clickText("Papelera");
    await sleep(800);
    await shot("papelera");

    expect(failures).toEqual([]);
  }, 300000);
});
