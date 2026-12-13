// Spec 011 (T-011): regresión visual del catálogo de componentes, en claro y oscuro, a 1280 y 900 px.
// Compara contra tests-e2e/__shots__/ dentro de Chrome (canvas), sin dependencias nuevas. Con E2E_UPDATE_SHOTS=1 reescribe las referencias.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Page, launchChrome } from "./cdp";

const WEB = resolve(__dirname, "../apps/web");
const DIR = join(__dirname, "__shots__");
const UPDATE = process.env.E2E_UPDATE_SHOTS === "1";
const PORT = 4197, CDP = 9357;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_PX = 12; // píxeles distintos que se toleran (en cifras absolutas: en cajas grandes una fracción diluiría cambios reales)

let server: ChildProcess, chrome: { stop: () => void }, page: Page;
beforeAll(async () => {
  server = spawn("bunx", ["vite", "--port", String(PORT), "--strictPort"], { cwd: WEB, stdio: "ignore", detached: true });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/catalog.html`)).ok) break; } catch { await sleep(300); } }
  chrome = await launchChrome(CDP);
  page = await Page.open(CDP);
  await page.send("Network.enable");
  await page.send("Network.setCacheDisabled", { cacheDisabled: true }); // sin caché: la captura debe reflejar el código actual
  await page.goto(`http://localhost:${PORT}/catalog.html`);
  await page.waitFor("document.querySelector('[aria-label=\"Componentes\"]')", 60000);
  // Sin animaciones ni cursor parpadeando: la captura debe ser determinista.
  await page.eval(`(() => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'; document.head.appendChild(s); })()`);
  await page.eval("document.fonts.ready.then(() => true)");
}, 180000);
afterAll(() => {
  chrome?.stop();
  try { if (server?.pid) process.kill(-server.pid, "SIGKILL"); } catch { /* ya terminó */ }
});

/** Compara dos PNG (base64) en el propio Chrome: número de píxeles con alguna diferencia de canal mayor que 24. */
const diff = (a: string, b: string) => page.eval<number>(`(async () => {
  const load = (b64) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/png;base64,' + b64; });
  const [x, y] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})]);
  if (x.width !== y.width || x.height !== y.height) return Infinity;
  const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
  const p = px(x), q = px(y); let n = 0;
  for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) > 24 || Math.abs(p[k + 1] - q[k + 1]) > 24 || Math.abs(p[k + 2] - q[k + 2]) > 24) n++;
  return n;
})()`);

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

for (const width of [1280, 900]) {
  describe(`catálogo a ${width} px`, () => {
    it("cada componente se ve igual que su referencia, en claro y oscuro", async () => {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await sleep(400);
      const names = await page.eval<string[]>(`[...document.querySelectorAll('[aria-label="Componentes"] > div.mb-6 > h3')].map(h => h.textContent)`);
      expect(names.length).toBeGreaterThan(20);
      mkdirSync(DIR, { recursive: true });
      const failures: string[] = [];
      for (const [i, name] of names.entries()) {
        for (const theme of ["light", "dark"] as const) {
          // Cada tema es la columna correspondiente de la rejilla `Both`.
          const box = await page.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
            const h = [...document.querySelectorAll('[aria-label="Componentes"] > div.mb-6 > h3')][${i}];
            const el = h?.parentElement?.querySelector('[data-theme="${theme}"]'); if (!el) return null;
            el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect();
            return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height };
          })()`);
          if (!box) { failures.push(`${name}/${theme}: no se encontró`); continue; }
          await sleep(60);
          const shot = (await page.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })).data as string;
          const file = join(DIR, `${slug(name)}-${theme}-${width}.png`);
          if (UPDATE || !existsSync(file)) { writeFileSync(file, Buffer.from(shot, "base64")); continue; }
          const d = await diff(readFileSync(file).toString("base64"), shot);
          if (d > MAX_PX) failures.push(`${name}/${theme}: ${d} píxeles distintos`);
        }
      }
      expect(failures).toEqual([]);
    }, 240000);
  });
}
