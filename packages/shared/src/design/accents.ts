// Colores de acento compartidos: cuatro paletas de 84 (vivos, pastel, degradados y grises/blancos/negros) y colores propios.
// Un acento se guarda como texto: «#rrggbb» (sólido) o «#rrggbb~#rrggbb» (degradado de dos paradas).
// Promovido a `@vnote/shared/design` (Spec 017, T-002) porque lo usan `content`, `tags`, `workspaces` y `diagrams`.

import { contrastRatio } from "./contrast";

export const ACCENT_PALETTE_SIZE = 84;
const HEX6 = /^#[0-9a-f]{6}$/i;

/** Acento sólido o degradado propio/de paleta (siempre empieza con «#»). */
export type CustomAccent = `#${string}`;

export function isHexColor(v: unknown): v is string { return typeof v === "string" && HEX6.test(v); }

/** Normaliza «#rrggbb» o «#rrggbb~#rrggbb» a minúsculas; devuelve `undefined` si no es válido. */
export function parseCustomAccent(v: unknown): CustomAccent | undefined {
  if (typeof v !== "string") return undefined;
  const parts = v.toLowerCase().split("~");
  if (parts.length > 2 || !parts.every(isHexColor)) return undefined;
  return parts.join("~") as CustomAccent;
}

export function accentStops(v: CustomAccent): [string, string?] {
  const [a, b] = v.split("~");
  return b ? [a!, b] : [a!];
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = s / 100, ll = l / 100;
  const k = (n: number) => (n + hh / 30) % 12;
  const a = ss * Math.min(ll, 1 - ll);
  const f = (n: number) => ll - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}

// Cada paleta es una cuadrícula de 12 columnas (familias de color, de rojo a magenta) por 7 filas (tonos), en orden de fila: así se ve ordenada por gamas.
export const ACCENT_COLUMNS = 12;
const ACCENT_ROWS = ACCENT_PALETTE_SIZE / ACCENT_COLUMNS;
/** Matiz de cada familia: rojo, coral/naranja, ámbar, amarillo, lima, verde, turquesa, cian, azul, índigo, violeta y magenta. */
const FAMILY_HUES = [0, 20, 38, 54, 84, 134, 168, 194, 218, 246, 278, 326] as const;
const grid = (make: (hue: number, row: number) => string): readonly CustomAccent[] =>
  Array.from({ length: ACCENT_PALETTE_SIZE }, (_, i) => make(FAMILY_HUES[i % ACCENT_COLUMNS]!, Math.floor(i / ACCENT_COLUMNS)) as CustomAccent);

const VIVID_TONES = [[96, 76], [96, 66], [94, 56], [92, 48], [86, 40], [80, 30], [72, 20]] as const;
const PASTEL_TONES = [[86, 92], [88, 86], [86, 80], [84, 75], [82, 70], [78, 64], [72, 58]] as const;
/** Saltos de matiz y rangos de luminosidad del degradado por fila: de tonos vecinos claros a contrastes profundos. */
const GRADIENT_SPECS = [
  { jump: 24, s1: 92, l1: 62, s2: 92, l2: 68 },
  { jump: 45, s1: 92, l1: 56, s2: 90, l2: 62 },
  { jump: 75, s1: 90, l1: 52, s2: 90, l2: 58 },
  { jump: 115, s1: 88, l1: 48, s2: 90, l2: 56 },
  { jump: 160, s1: 88, l1: 46, s2: 88, l2: 54 },
  { jump: 215, s1: 86, l1: 42, s2: 88, l2: 50 },
  { jump: 275, s1: 82, l1: 36, s2: 86, l2: 46 },
] as const;

const PURE_NEUTRAL_L = [100, 89, 74, 56, 38, 20, 0] as const;
const TINTED_NEUTRAL_L = [95, 86, 73, 57, 41, 25, 12] as const;
/** Columna 0: acromáticos puros (#ffffff a #000000). Columnas 1–11: subtonos arquitectónicos sutiles [matiz, saturación]. */
const NEUTRAL_COLUMNS: readonly [number, number][] = [
  [0, 0],
  [42, 24],
  [30, 18],
  [14, 14],
  [345, 14],
  [290, 14],
  [250, 12],
  [224, 16],
  [202, 20],
  [180, 16],
  [148, 14],
  [82, 14],
];

/** 84 colores vivos: 12 familias, cada columna de luminoso a profundo. */
export const VIVID_ACCENTS: readonly CustomAccent[] = grid((h, r) => hslToHex(h, VIVID_TONES[r % ACCENT_ROWS]![0], VIVID_TONES[r % ACCENT_ROWS]![1]));
/** 84 colores pastel: las mismas familias, de porcelana suave a pastel empolvado. */
export const PASTEL_ACCENTS: readonly CustomAccent[] = grid((h, r) => hslToHex(h, PASTEL_TONES[r % ACCENT_ROWS]![0], PASTEL_TONES[r % ACCENT_ROWS]![1]));
/** 84 degradados: cada columna parte de una familia y cada fila avanza más lejos por la rueda, sin repeticiones. */
export const GRADIENT_ACCENTS: readonly CustomAccent[] = grid((h, r) => {
  const spec = GRADIENT_SPECS[r % ACCENT_ROWS]!;
  return `${hslToHex(h, spec.s1, spec.l1)}~${hslToHex(h + spec.jump, spec.s2, spec.l2)}`;
});
/** 84 grises, blancos y negros: columna 0 acromática pura (#ffffff → #000000) y 11 subtonos neutros. */
export const NEUTRAL_ACCENTS: readonly CustomAccent[] = Array.from({ length: ACCENT_PALETTE_SIZE }, (_, i) => {
  const col = i % ACCENT_COLUMNS;
  const row = Math.floor(i / ACCENT_COLUMNS);
  if (col === 0) return hslToHex(0, 0, PURE_NEUTRAL_L[row]!) as CustomAccent;
  const [h, s] = NEUTRAL_COLUMNS[col]!;
  return hslToHex(h, s, TINTED_NEUTRAL_L[row]!) as CustomAccent;
});

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

/** Texto legible sobre un fondo del color dado (negro o blanco, el de mayor contraste). */
export function onColor(hex: string): "#000000" | "#ffffff" {
  const L = luminance(hex);
  return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? "#000000" : "#ffffff";
}

/** Texto legible sobre un acento sólido o degradado (se calcula sobre el extremo más desfavorable). */
export function accentOnColor(v: CustomAccent): "#000000" | "#ffffff" {
  const stops = accentStops(v).filter((x): x is string => !!x);
  const minBlack = Math.min(...stops.map((s) => contrastRatio("#000000", s)));
  const minWhite = Math.min(...stops.map((s) => contrastRatio("#ffffff", s)));
  return minBlack >= minWhite ? "#000000" : "#ffffff";
}

export type StickyColorStyle = "fill" | "panel";

export interface StickySurface {
  background: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  raisedColor: string;
  cardColor: string;
  panelBg: string;
  effectiveStops: string[];
  groupHeaderBackground: string;
  groupBodyBackground: string;
  groupBorderColor: string;
}

function mixHex(hex: string, target: "#ffffff" | "#000000", alpha: number): string {
  const targetVal = target === "#ffffff" ? 255 : 0;
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const ch = parseInt(hex.slice(i, i + 2), 16);
        return Math.round(ch * (1 - alpha) + targetVal * alpha)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

const MUTED_ALPHA_STEPS = [0.72, 0.78, 0.84, 0.9, 0.95, 1] as const;

/** Calcula la superficie, contraste AA y colores de grupo para un acento en estilo "fill" o "panel". */
export function stickySurface(accent: CustomAccent, style: StickyColorStyle = "fill"): StickySurface {
  const [a] = accentStops(accent);
  const groupBodyBackground = `color-mix(in srgb, ${a} 12%, transparent)`;
  const groupBorderColor = `color-mix(in srgb, ${a} 55%, rgba(0,0,0,0.2))`;

  if (style === "panel") {
    const bg = accentSwatch(accent);
    return {
      background: bg,
      textColor: "#1f1e1b",
      mutedColor: "#4b4945",
      borderColor: "rgba(0,0,0,0.14)",
      raisedColor: "rgba(0,0,0,0.08)",
      cardColor: "#ffffff",
      panelBg: "#faf9f7",
      effectiveStops: ["#faf9f7"],
      groupHeaderBackground: bg,
      groupBodyBackground,
      groupBorderColor,
    };
  }

  const textColor = accentOnColor(accent);
  const stops = accentStops(accent).filter((x): x is string => !!x);
  let alpha = 0;
  let effectiveStops = stops;
  const veilTarget = textColor === "#000000" ? "#ffffff" : "#000000";

  if (Math.min(...stops.map((s) => contrastRatio(textColor, s))) < 4.5) {
    while (alpha < 1) {
      alpha = Math.min(1, Math.round((alpha + 0.02) * 100) / 100);
      effectiveStops = stops.map((s) => mixHex(s, veilTarget, alpha));
      if (Math.min(...effectiveStops.map((s) => contrastRatio(textColor, s))) >= 4.6) break;
    }
  }

  const isDarkText = textColor === "#000000";
  const defaultRaisedAlpha = isDarkText ? 0.08 : 0.16;
  const defaultRaisedStops = effectiveStops.map((s) => mixHex(s, textColor, defaultRaisedAlpha));
  const useDefaultRaised = Math.min(...defaultRaisedStops.map((s) => contrastRatio(textColor, s))) >= 4.5;
  const raisedColor = useDefaultRaised
    ? isDarkText
      ? "rgba(0,0,0,0.08)"
      : "rgba(255,255,255,0.16)"
    : isDarkText
      ? "rgba(255,255,255,0.28)"
      : "rgba(0,0,0,0.24)";
  const raisedStops = useDefaultRaised
    ? defaultRaisedStops
    : effectiveStops.map((s) => mixHex(s, veilTarget, isDarkText ? 0.28 : 0.24));

  const checkStops = [...effectiveStops, ...raisedStops];
  let mutedColor: string = textColor;
  for (const ma of MUTED_ALPHA_STEPS) {
    if (ma === 1) {
      mutedColor = textColor;
      break;
    }
    if (Math.min(...checkStops.map((s) => contrastRatio(mixHex(s, textColor, ma), s))) >= 4.5) {
      mutedColor = isDarkText ? `rgba(0,0,0,${ma})` : `rgba(255,255,255,${ma})`;
      break;
    }
  }

  const veilRgb = isDarkText ? "255,255,255" : "0,0,0";
  const swatch = accentSwatch(accent);
  const background =
    alpha > 0 ? `linear-gradient(rgba(${veilRgb},${alpha}), rgba(${veilRgb},${alpha})), ${swatch}` : swatch;

  return {
    background,
    textColor,
    mutedColor,
    borderColor: isDarkText ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.22)",
    raisedColor,
    cardColor: isDarkText ? "#ffffff" : "#1f1e1b",
    panelBg: "#faf9f7",
    effectiveStops,
    groupHeaderBackground: background,
    groupBodyBackground,
    groupBorderColor,
  };
}

/** Variables CSS locales para que botones, íconos, insignias y controles hereden contraste AA sobre la superficie de la nota. */
export function stickySurfaceVars(surface: StickySurface): Record<string, string> {
  return {
    "--c-text": surface.textColor,
    "--c-text-muted": surface.mutedColor,
    "--c-text-placeholder": surface.mutedColor,
    "--c-border": surface.borderColor,
    "--c-border-control": surface.borderColor,
    "--c-raised": surface.raisedColor,
    "--c-card": surface.cardColor,
  };
}

/** Variables CSS de un acento propio: color base, texto de acento legible, texto sobre el acento y, si es degradado, el relleno. */
export function customAccentVars(v: CustomAccent): Record<string, string> {
  const [a, b] = accentStops(v);
  const vars: Record<string, string> = {
    "--c-accent": a,
    "--c-accent-text": `color-mix(in srgb, ${a} 55%, var(--c-text))`,
    "--c-on-accent": onColor(a),
  };
  if (b) vars["--c-accent-fill"] = `linear-gradient(90deg, ${a}, ${b})`;
  return vars;
}

/** CSS `background` para una muestra del acento. */
export function accentSwatch(v: CustomAccent): string {
  const [a, b] = accentStops(v);
  return b ? `linear-gradient(135deg, ${a}, ${b})` : a;
}

export const MAX_SAVED_ACCENTS = 64;
