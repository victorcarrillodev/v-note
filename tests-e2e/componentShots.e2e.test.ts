// Herramienta de captura (T-1 de detallado-componentes): inserta cada componente en una página real, en claro y oscuro,
// y guarda un PNG por componente. Solo escribe archivos con E2E_SHOTS=<carpeta>; sin ella solo comprueba que cada componente aparece.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "./cdp";
import { ensureSpace, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4199, 9359); }, 120000);
afterAll(() => web?.stop());

type Shot = { id: string; group: "texto" | "estudio" | "medios" | "paneles"; keys: string; selector: string; fill?: string; clickFirst?: boolean };
/** `keys`: lo que se escribe en un párrafo vacío (atajo de Markdown o «/» + búsqueda + Enter). `selector`: el bloque que debe aparecer. */
const SHOTS: Shot[] = [
  { id: "encabezado", group: "texto", keys: "# Título de la sección", selector: '[data-content-type="heading"]' },
  { id: "lista-viñetas", group: "texto", keys: "- Primer punto", selector: '[data-content-type="bulletListItem"]' },
  { id: "lista-numerada", group: "texto", keys: "1. Primer paso", selector: '[data-content-type="numberedListItem"]' },
  { id: "tareas", group: "texto", keys: "[] Revisar el capítulo", selector: '[data-content-type="checkListItem"]' },
  { id: "cita", group: "texto", keys: "> Una idea que vale la pena recordar", selector: '[data-content-type="quote"]' },
  { id: "bloque-codigo", group: "texto", keys: "/código", selector: '[data-content-type="codeBlock"], [data-content-type="code"]', fill: "function suma(a, b) {\n  return a + b;\n}" },
  { id: "aviso", group: "texto", keys: "/aviso", selector: '[data-content-type="callout"]', fill: "Recuerda repasar este tema antes del examen." },
  { id: "tabla", group: "texto", keys: "/tabla", selector: '[data-content-type="table"]' },
  { id: "ecuacion", group: "estudio", keys: "/ecuación", selector: '[data-content-type="equation"]', clickFirst: true, fill: "E = mc^2 + \\frac{a}{b}" },
  { id: "diagrama-texto", group: "estudio", keys: "/diagrama", selector: '[data-content-type="mermaid"], [data-content-type="diagram"]', clickFirst: true, fill: "graph TD; A[Inicio] --> B[Proceso]; B --> C[Fin]" },
];

async function fresh(p: Page, title: string) {
  await newPage(p, title);
  await p.eval("document.querySelector('.bn-editor').focus()");
  await sleep(200);
}
async function insert(p: Page, keys: string) {
  if (keys.startsWith("/")) {
    await p.typeText("/"); await sleep(300);
    await p.typeText(keys.slice(1)); await sleep(500);
    await p.key("Enter", "Enter", 13); await sleep(700);
  } else {
    // Las reglas de Markdown (`# `, `- `…) solo reaccionan a teclas reales: el prefijo se escribe tecla a tecla y el resto de una vez.
    const cut = keys.indexOf(" ") + 1;
    for (const ch of keys.slice(0, cut)) { await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); }
    await sleep(250); await p.typeText(keys.slice(cut)); await sleep(400);
  }
}
const setTheme = (p: Page, t: "light" | "dark") => p.eval(`document.documentElement.setAttribute('data-theme', '${t}')`);
async function snap(p: Page, dir: string, name: string, selector: string) {
  const r = await p.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect();
    return { x: Math.max(0, b.x - 24), y: Math.max(0, b.y - 16), width: b.width + 48, height: b.height + 32 };
  })()`);
  if (!r) return false;
  const s = await p.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
  writeFileSync(join(dir, `${name}.png`), Buffer.from(s.data, "base64"));
  return true;
}

describe("capturas de componentes", () => {
  it("cada componente aparece y se captura en claro y oscuro", async () => {
    const dir = process.env.E2E_SHOTS;
    const p = await web.open();
    await ensureSpace(p);
    const missing: string[] = [];
    for (const s of SHOTS) {
      await fresh(p, `Muestra ${s.id}`);
      await insert(p, s.keys);
      if (s.fill) {
        if (s.clickFirst) { await p.click(s.selector); await sleep(400); }
        await p.typeText(s.fill); await sleep(500);
        if (s.clickFirst) { await p.key("Escape", "Escape", 27); await sleep(700); }
      }
      const found = await p.eval<boolean>(`!!document.querySelector(${JSON.stringify(s.selector)})`);
      if (!found) { missing.push(s.id); continue; }
      if (dir) {
        mkdirSync(join(dir, s.group), { recursive: true });
        for (const t of ["light", "dark"] as const) {
          await setTheme(p, t); await sleep(250);
          await snap(p, join(dir, s.group), `${s.id}.${t}`, s.selector);
        }
        await setTheme(p, "light");
      }
    }
    console.log("SIN INSERTAR:", missing.join(", ") || "(ninguno)");
    expect(missing).toEqual([]);
  }, 300000);
});
