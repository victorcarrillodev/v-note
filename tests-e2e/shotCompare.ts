// Comparación de capturas de la spec 011 (T-011), común a catalogShots y appShots: se hace dentro de Chrome (canvas), sin dependencias nuevas.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "./cdp";

export const SHOTS_DIR = join(__dirname, "__shots__");
export const UPDATE_SHOTS = process.env.E2E_UPDATE_SHOTS === "1";
/** Píxeles distintos que se toleran (en cifras absolutas: en cajas grandes una fracción diluiría cambios reales). */
export const MAX_PX = 12;

export const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Número de píxeles con alguna diferencia de canal mayor que 24 entre dos PNG (base64); `Infinity` si el tamaño cambió. */
export const diffPng = (page: Page, a: string, b: string) => page.eval<number>(`(async () => {
  const load = (b64) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/png;base64,' + b64; });
  const [x, y] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})]);
  if (x.width !== y.width || x.height !== y.height) return Infinity;
  const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
  const p = px(x), q = px(y); let n = 0;
  for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) > 24 || Math.abs(p[k + 1] - q[k + 1]) > 24 || Math.abs(p[k + 2] - q[k + 2]) > 24) n++;
  return n;
})()`);

/** Compara `shot` (PNG base64) con la referencia `name`; si no existe (o `E2E_UPDATE_SHOTS=1`) la escribe. Devuelve el fallo, si lo hay. */
export async function checkShot(page: Page, name: string, shot: string): Promise<string | null> {
  mkdirSync(SHOTS_DIR, { recursive: true });
  const file = join(SHOTS_DIR, `${name}.png`);
  if (UPDATE_SHOTS || !existsSync(file)) { writeFileSync(file, Buffer.from(shot, "base64")); return null; }
  const d = await diffPng(page, readFileSync(file).toString("base64"), shot);
  return d > MAX_PX ? `${name}: ${d} píxeles distintos` : null;
}
