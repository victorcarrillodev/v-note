import { sha256Hex } from "@vnote/modules/content";
import type { GuideShots } from "./guidePlan";

/** Capturas de la app empaquetadas con ella (carpeta `shots/`). La clave es la ruta sin carpeta base ni extensión. */
declare global { interface ImportMeta { glob(pattern: string, opts: Record<string, unknown>): Record<string, string> } }
const FILES = import.meta.glob("./shots/**/*.png", { query: "?url", import: "default", eager: true });

/** Lee las capturas y calcula su hash. Una que no se pueda leer se omite: la guía sigue funcionando sin ella. */
export async function loadGuideShots(): Promise<GuideShots> {
  const out: GuideShots = {};
  for (const [path, url] of Object.entries(FILES)) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      out[path.replace("./shots/", "").replace(/\.png$/, "")] = { hash: await sha256Hex(bytes), bytes };
    } catch { /* sin esta captura */ }
  }
  return out;
}
