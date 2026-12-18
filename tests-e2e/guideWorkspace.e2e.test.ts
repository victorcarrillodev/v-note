// Espacio de bienvenida (T-5 de detallado-componentes): tras el primer arranque existe el espacio «Guía de la app» y sus páginas se dibujan en el editor real.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { ensureSpace, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4201, 9361); }, 120000);
afterAll(() => web?.stop());

const clickText = (sel: string, text: string) => `(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => (e.innerText ?? "").trim().startsWith(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`;

describe("espacio de bienvenida (navegador real)", () => {
  it("existe tras el primer arranque y muestra los componentes de la guía", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await p.waitFor("!!document.querySelector('aside nav')", 20000);
    await sleep(2500); // la guía se siembra en segundo plano
    // el selector de espacios (menú de Radix: pide ratón real) lista la guía y Mis apuntes
    await p.eval(`document.querySelector('[data-tour="workspace-switcher"]')?.setAttribute('data-t','sw')`);
    await p.click("[data-t=sw]"); await sleep(600);
    const opened = await p.eval<boolean>(`(() => { const it = [...document.querySelectorAll('[role=menuitem]')].find(e => e.innerText.trim().includes('Guía de la app')); if (!it) return false; it.setAttribute('data-t','guide'); return true; })()`);
    expect(opened).toBe(true);
    await p.click("[data-t=guide]");
    await p.waitFor("!!document.querySelector('aside nav')", 15000);
    await sleep(800);
    await p.eval(`([...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? '').includes('Alternar subpáginas de Guía')) ?? document.querySelector('[aria-label^="Alternar subpáginas"]'))?.setAttribute('data-t','tog')`);
    await p.click("[data-t=tog]"); await sleep(600);
    // «Espacios de trabajo» lleva una captura real: debe cargar de verdad (adjunto sembrado y leído del almacén)
    expect(await p.eval<boolean>(clickText("aside nav *", "Espacios de trabajo"))).toBe(true);
    await p.waitFor("[...document.querySelectorAll('.bn-editor img')].some(i => i.complete && i.naturalWidth > 100)", 20000);
    // «Estudio y código» dibuja la ecuación y el diagrama
    expect(await p.eval<boolean>(clickText("aside nav *", "Estudio y código"))).toBe(true);
    await p.waitFor("!!document.querySelector('[data-content-type=\"equation\"]')", 15000);
    await p.waitFor("!!document.querySelector('[data-content-type=\"mermaid\"]')", 15000);
    await sleep(1500);
    const dir = process.env.E2E_SHOTS;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      const s = await p.send("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(dir, "guia-estudio.png"), Buffer.from(s.data, "base64"));
    }
  }, 120000);
});
