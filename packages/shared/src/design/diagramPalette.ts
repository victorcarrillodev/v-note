/**
 * Paleta de relleno de los diagramas. Los diagramas guardan el color como hexadecimal (formato de archivo ya existente, RNF-11),
 * así que el valor guardado no cambia; al DIBUJAR se traduce al token del tema para que se vea bien en claro y oscuro.
 */
export const DIAGRAM_COLORS: { id: string; hex: string; token: string }[] = [
  { id: "blue", hex: "#dbeafe", token: "var(--block-blue-bg)" }, { id: "green", hex: "#dcfce7", token: "var(--block-green-bg)" },
  { id: "yellow", hex: "#fef9c3", token: "var(--block-yellow-bg)" }, { id: "red", hex: "#fee2e2", token: "var(--block-red-bg)" },
  { id: "purple", hex: "#ede9fe", token: "var(--block-purple-bg)" }, { id: "orange", hex: "#ffedd5", token: "var(--block-orange-bg)" },
  { id: "gray", hex: "#e5e7eb", token: "var(--block-gray-bg)" }, { id: "white", hex: "#ffffff", token: "var(--c-card)" },
];

/** Relleno a dibujar para un color guardado: el token del tema si es de la paleta; si es otro valor (archivos antiguos), tal cual. */
export const fillFor = (stored: string): string => {
  if (stored === "none") return "transparent";
  if (stored.startsWith("palette:")) {
    const id = stored.slice(8);
    return id === "white" ? "var(--c-card)" : id === "ink" ? "var(--c-text)" : `var(--block-${id}-bg)`;
  }
  return DIAGRAM_COLORS.find((c) => c.hex.toLowerCase() === stored.toLowerCase())?.token ?? stored;
};

/** Ids de la paleta de diagramas (los mismos que valida el núcleo): los ocho rellenos de siempre, marrón, rosa y la tinta. */
export const DIAGRAM_PALETTE_IDS: readonly string[] = [...DIAGRAM_COLORS.map((c) => c.id), "brown", "pink", "ink"];

/** Color de contorno, línea o texto a dibujar: id de paleta → token de texto del color de bloque; hexadecimal → tal cual. */
export const strokeFor = (stored: string): string => {
  if (!stored.startsWith("palette:")) return stored;
  const id = stored.slice(8);
  return id === "ink" || id === "white" ? "var(--c-text)" : `var(--block-${id}-text)`;
};

import { accentStops, onColor, parseCustomAccent, type CustomAccent } from "./accents";
import { colors } from "./tokens";

/** Colores de paleta que se ofrecen según el uso: relleno (con blanco, marrón y rosa) o contorno/línea/texto (tinta y los tonos fuertes). */
export const paletteFor = (role: "fill" | "stroke" | "text"): string[] =>
  role === "fill" ? [...DIAGRAM_COLORS.map((c) => c.id), "brown", "pink"] : ["ink", "gray", "brown", "red", "orange", "yellow", "green", "blue", "purple", "pink"];

// --- Presets de aspecto global y esquemas de color (Spec 017, T-003) ---

export const DIAGRAM_LOOKS = ["clean", "sketch", "mono"] as const;
export type DiagramLook = (typeof DIAGRAM_LOOKS)[number];

export const DIAGRAM_SCHEME_PRESETS = ["semantic", "monochrome", "pastel", "page-accent"] as const;
export type DiagramSchemePreset = (typeof DIAGRAM_SCHEME_PRESETS)[number];
export type DiagramColorScheme = DiagramSchemePreset | `accent:${CustomAccent}`;

export const DIAGRAM_SEMANTIC_ROLES = ["start", "end", "decision", "process", "entity", "container", "note", "danger"] as const;
export type DiagramSemanticRole = (typeof DIAGRAM_SEMANTIC_ROLES)[number];

export function isDiagramLook(v: unknown): v is DiagramLook {
  return typeof v === "string" && (DIAGRAM_LOOKS as readonly string[]).includes(v);
}

export function isDiagramColorScheme(v: unknown): v is DiagramColorScheme {
  if (typeof v !== "string") return false;
  if ((DIAGRAM_SCHEME_PRESETS as readonly string[]).includes(v)) return true;
  if (!v.startsWith("accent:")) return false;
  return parseCustomAccent(v.slice(7)) !== undefined;
}

export type ResolvedNodeColors = { fill: string; stroke: string; text: string };

const SEMANTIC_BLOCK_COLOR: Record<DiagramSemanticRole, string> = {
  start: "green",
  end: "red",
  decision: "yellow",
  process: "blue",
  entity: "purple",
  container: "gray",
  note: "orange",
  danger: "red",
};

const PASTEL_BLOCK_COLOR: Record<DiagramSemanticRole, string> = {
  start: "green",
  end: "pink",
  decision: "yellow",
  process: "blue",
  entity: "purple",
  container: "gray",
  note: "brown",
  danger: "orange",
};

function mixHex(a: string, b: string, weightA: number): string {
  const w = Math.max(0, Math.min(1, weightA));
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * w + ((pb >> shift) & 255) * (1 - w));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}

function accentRoleColors(accent: CustomAccent, role: DiagramSemanticRole, dark: boolean): ResolvedNodeColors {
  const [c1, c2] = accentStops(accent);
  const base = c2 && (role === "decision" || role === "entity" || role === "note") ? c2 : c1;
  const theme = dark ? "dark" : "light";
  const surface = colors.card[theme];
  const ink = colors.text[theme];
  if (role === "start" || role === "end") {
    const fill = mixHex(base, surface, dark ? 0.36 : 0.24);
    return { fill, stroke: base, text: onColor(fill) };
  }
  if (role === "container") {
    return { fill: mixHex(base, surface, dark ? 0.14 : 0.08), stroke: mixHex(base, ink, 0.55), text: ink };
  }
  if (role === "decision" || role === "entity") {
    const fill = mixHex(base, surface, dark ? 0.28 : 0.18);
    return { fill, stroke: base, text: onColor(fill) };
  }
  if (role === "note") {
    const fill = mixHex(base, surface, dark ? 0.22 : 0.14);
    return { fill, stroke: mixHex(base, surface, 0.72), text: onColor(fill) };
  }
  const fill = mixHex(base, surface, dark ? 0.2 : 0.12);
  return { fill, stroke: mixHex(base, ink, 0.75), text: onColor(fill) };
}

/**
 * Resuelve relleno, contorno y texto para un rol semántico bajo el esquema activo.
 * Soporta los 4 presets y cualquiera de los 3×66 colores `accent:#rrggbb` / `accent:#rrggbb~#rrggbb`.
 */
export function resolveSchemeNodeColors(
  scheme: DiagramColorScheme,
  role: DiagramSemanticRole,
  dark: boolean,
  pageAccent?: string,
): ResolvedNodeColors {
  if (scheme.startsWith("accent:")) {
    const parsed = parseCustomAccent(scheme.slice(7));
    if (parsed) return accentRoleColors(parsed, role, dark);
  }
  if (scheme === "page-accent") {
    const parsed = parseCustomAccent(pageAccent);
    if (parsed) return accentRoleColors(parsed, role, dark);
    return {
      fill: role === "container" ? "var(--c-raised)" : "color-mix(in srgb, var(--c-accent) 16%, var(--c-card))",
      stroke: role === "container" ? "var(--c-border-control)" : "var(--c-accent)",
      text: "var(--c-text)",
    };
  }
  if (scheme === "monochrome") {
    if (role === "start" || role === "end") {
      return { fill: "var(--c-raised)", stroke: "var(--c-text)", text: "var(--c-text)" };
    }
    if (role === "container") {
      return { fill: "var(--c-canvas)", stroke: "var(--c-border-control)", text: "var(--c-text-muted)" };
    }
    return { fill: "var(--c-card)", stroke: "var(--c-border-control)", text: "var(--c-text)" };
  }
  const map = scheme === "pastel" ? PASTEL_BLOCK_COLOR : SEMANTIC_BLOCK_COLOR;
  const id = map[role];
  return {
    fill: `var(--block-${id}-bg)`,
    stroke: `var(--block-${id}-text)`,
    text: "var(--c-text)",
  };
}
