// Spec 011 (T-011): regresión visual del catálogo de componentes, en claro y oscuro, a 1280 y 900 px.
// Compara contra tests-e2e/__shots__/ dentro de Chrome (canvas), sin dependencias nuevas. Con E2E_UPDATE_SHOTS=1 reescribe las referencias.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { Page, launchChrome } from "./cdp";
import { checkShot, slug } from "./shotCompare";

const WEB = resolve(__dirname, "../apps/web");
const PORT = 4197, CDP = 9357;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

for (const width of [1280, 900]) {
  describe(`catálogo a ${width} px`, () => {
    it("cada componente se ve igual que su referencia, en claro y oscuro", async () => {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await sleep(400);
      const names = await page.eval<string[]>(`[...document.querySelectorAll('[aria-label="Componentes"] > div.mb-6 > h3')].map(h => h.textContent)`);
      expect(names.length).toBeGreaterThan(20);
      const failures: string[] = [];
      for (const [i, name] of names.entries()) {
        for (const theme of ["light", "dark"] as const) {
          // Cada tema es la columna correspondiente de la rejilla `Both`.
          // Solo se muestra la entrada a capturar: así su posición (y el redondeo de texto) no depende de la altura de las demás.
          const box = await page.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
            const all = [...document.querySelectorAll('[aria-label="Componentes"] > div.mb-6')];
            all.forEach((d, k) => { d.style.display = k === ${i} ? '' : 'none'; });
            const el = all[${i}]?.querySelector('[data-theme="${theme}"]'); if (!el) return null;
            el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect();
            return { x: Math.round(b.x + scrollX), y: Math.round(b.y + scrollY), width: Math.round(b.width), height: Math.round(b.height) };
          })()`);
          if (!box) { failures.push(`${name}/${theme}: no se encontró`); continue; }
          await sleep(60);
          const shot = (await page.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })).data as string;
          const fail = await checkShot(page, `${slug(name)}-${theme}-${width}`, shot);
          if (fail) failures.push(fail);
        }
      }
      await page.eval(`document.querySelectorAll('[aria-label="Componentes"] > div.mb-6').forEach((d) => { d.style.display = ''; })`);
      expect(failures).toEqual([]);
    }, 240000);
  });
}
