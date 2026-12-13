import { contrastRatio } from "@vnote/shared/design";
import type { ChartStyle, PaletteId } from "./spec";

/** Paletas categóricas con ≥3:1 de contraste contra fondo claro (#FFFFFF) y oscuro (#1F1F1F) (RF-8.4). La «safe» es apta para daltonismo (Okabe-Ito ajustada). */
export const PALETTE_COLORS: Record<PaletteId, readonly string[]> = {
  safe: ["#0072B2", "#D55E00", "#009E73", "#CC79A7", "#A67C00", "#7A5FC4", "#3A8FD6", "#7A7A7A"],
  vivid: ["#2563EB", "#DC2626", "#059669", "#C026D3", "#B45309", "#8B5CF6", "#0891B2", "#DB2777"],
  mono: ["#2F6FB0", "#5B8FC9", "#1F77B4", "#4A86C5", "#2D6FA8", "#3A7CC0", "#2A74B5", "#3578B5"],
};
export const SEQUENTIAL = ["#E6F0FA", "#A9CBEA", "#6AA6D9", "#2F7FC1", "#0B4F8A"] as const;
export const DIVERGING = ["#B2182B", "#EF8A62", "#F7F7F7", "#67A9CF", "#2166AC"] as const;

export const LIGHT_BG = "#FFFFFF";
export const DARK_BG = "#1F1F1F";
export const MIN_CONTRAST = 3;

export type SeriesColor = { color: string; variant: number };

/** Color de la serie `index`: el elegido a mano, o el de la paleta (se repite con `variant` > 0 pasada su longitud; CL-4). */
export function seriesColor(style: Pick<ChartStyle, "palette" | "colors">, name: string, index: number): SeriesColor {
  const list = PALETTE_COLORS[style.palette];
  const manual = style.colors[name];
  return { color: manual ?? list[index % list.length]!, variant: Math.floor(index / list.length) };
}

/** Garantiza contraste ≥3:1 contra el fondo oscureciendo/aclarando el color (para colores elegidos a mano). */
export function ensureContrast(hex: string, bg: string, min = MIN_CONTRAST): string {
  if (contrastRatio(hex, bg) >= min) return hex;
  const n = parseInt(hex.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const towards = contrastRatio("#000000", bg) >= contrastRatio("#FFFFFF", bg) ? 0 : 255;
  for (let k = 1; k <= 20; k++) {
    const c = rgb.map((v) => Math.round(v + (towards - v) * (k / 20)));
    const out = `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    if (contrastRatio(out, bg) >= min) return out;
  }
  return towards === 0 ? "#000000" : "#FFFFFF";
}

/** Interpola un color de una rampa por t ∈ [0, 1]. */
export function ramp(stops: readonly string[], t: number): string {
  const k = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(k));
  const mix = (a: string, b: string, f: number) => {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - f) + ((pb >> s) & 255) * f);
    return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
  };
  return mix(stops[i]!, stops[i + 1]!, k - i);
}
