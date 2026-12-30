import { toCsv } from "../domain/table";
import { FALLBACK_COLORS, sceneToSvg, type ThemeColors } from "../domain/svg";
import type { Scene } from "../domain/scene";
import type { Table } from "../domain/spec";
import type { FileSaver } from "../ports/chartDataSource";

/** Colores del tema activo ya resueltos (las variables CSS no viajan en un SVG exportado). */
export function readTheme(el: Element | null): ThemeColors {
  if (!el || typeof getComputedStyle === "undefined") return FALLBACK_COLORS;
  const cs = getComputedStyle(el);
  const get = (v: string, d: string) => cs.getPropertyValue(v).trim() || d;
  return { ink: get("--c-text", FALLBACK_COLORS.ink), muted: get("--c-text-muted", FALLBACK_COLORS.muted), grid: get("--c-border", FALLBACK_COLORS.grid), bg: get("--c-card", FALLBACK_COLORS.bg) };
}

const svgOf = (scene: Scene, theme: ThemeColors, title: string, desc: string, transparent = false): string => sceneToSvg(scene, theme, { background: transparent ? null : theme.bg, title, desc });

/** SVG → PNG con el doble de resolución (D-11). */
export async function svgToPng(svg: string, w: number, h: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("SVG")); i.src = url; });
    const canvas = document.createElement("canvas");
    canvas.width = w * 2; canvas.height = h * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.scale(2, 2); ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("PNG"))), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

/** Descarga por el navegador cuando la plataforma no inyecta un `FileSaver`. */
export const browserSaver: FileSaver = {
  async save(name, data) {
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL?.(url), 1000);
  },
};

export type ExportKind = "png" | "pngTransparent" | "svg" | "csv";
const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export const safeName = (title: string): string => {
  const base = (title.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "") || "grafica").slice(0, 60);
  return WINDOWS_RESERVED_NAME.test(base) ? `_${base}` : base;
};

/** Exporta sin alterar la gráfica; devuelve el motivo si falla (RF-7.5). */
export async function exportChart(kind: ExportKind, a: { scene: Scene; theme: ThemeColors; title: string; desc: string; table: Table; saver: FileSaver }): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const name = safeName(a.title);
    if (kind === "csv") await a.saver.save(`${name}.csv`, new Blob([toCsv(a.table)], { type: "text/csv;charset=utf-8" }));
    else if (kind === "svg") await a.saver.save(`${name}.svg`, new Blob([svgOf(a.scene, a.theme, a.title, a.desc)], { type: "image/svg+xml" }));
    else await a.saver.save(`${name}.png`, await svgToPng(svgOf(a.scene, a.theme, a.title, a.desc, kind === "pngTransparent"), a.scene.w, a.scene.h));
    return { ok: true };
  } catch (e) { return { ok: false, reason: e instanceof Error ? e.message : String(e) }; }
}
