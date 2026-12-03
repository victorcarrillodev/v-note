// Captura las maquetas «ideal» (docs/design/componentes/ideal/index.html) en claro y oscuro. Uso: CHROME_BIN=/ruta/chrome bun docs/design/componentes/capture-ideal.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Page, launchChrome } from "../../../tests-e2e/cdp";

const OUT = resolve(__dirname, "ideal");
const PAGE = `file://${resolve(__dirname, "ideal/index.html")}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const chrome = await launchChrome(9371);
try {
  const p = await Page.open(9371, PAGE);
  await p.send("Emulation.setDeviceMetricsOverride", { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  const ids = await p.eval<string[]>("[...document.querySelectorAll('[data-shot]')].map(e => e.getAttribute('data-shot'))");
  for (const id of ids) {
    const [group, name] = id.split("/");
    mkdirSync(resolve(OUT, group!), { recursive: true });
    for (const t of ["light", "dark"]) {
      await p.eval(`document.documentElement.setAttribute('data-theme', '${t}')`);
      await sleep(120);
      const r = await p.eval<{ x: number; y: number; width: number; height: number }>(`(() => { const el = document.querySelector('[data-shot="${id}"]'); el.scrollIntoView({block:'start'}); const b = el.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
      const s = await p.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
      writeFileSync(resolve(OUT, group!, `${name}.${t}.png`), Buffer.from(s.data, "base64"));
    }
    console.log("ok", id);
  }
} finally { chrome.stop(); }
