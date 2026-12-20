// Tema de Mermaid ligado a los tokens del sistema de diseño (spec 017, RF-6, RF-7, RF-8). TS puro: la UI lee los tokens con
// `getComputedStyle` y los pasa aquí; este archivo solo arma la configuración y limpia el SVG.
import type { DiagramLook } from "@vnote/shared/design";

/** Valores de los tokens activos que usa el tema (claro u oscuro). */
export type MermaidTokens = { canvas: string; card: string; text: string; muted: string; border: string; accent: string; font: string; mono: string; sketch: string };

/** Token CSS que alimenta cada valor; la UI los resuelve en vivo. */
export const MERMAID_TOKEN_VARS: Record<keyof MermaidTokens, string> = {
  canvas: "--c-canvas",
  card: "--c-card",
  text: "--c-text",
  muted: "--c-text-muted",
  border: "--c-border",
  accent: "--c-accent",
  font: "--font-sans",
  mono: "--font-mono",
  sketch: "--font-indie-flower",
};

/** Configuración de `mermaid.initialize`: tema `base` con variables tomadas de los tokens; `strict` sin HTML del usuario. */
export function buildMermaidInitConfig(t: MermaidTokens, opts: { look?: DiagramLook; dark?: boolean; htmlLabels?: boolean } = {}) {
  const look = opts.look ?? "clean";
  const fontFamily = look === "mono" ? t.mono : look === "sketch" ? t.sketch : t.font;
  const html = opts.htmlLabels ?? true;
  return {
    startOnLoad: false,
    securityLevel: "strict" as const,
    theme: "base" as const,
    darkMode: opts.dark ?? false,
    fontFamily,
    ...(look === "sketch" ? { look: "handDrawn" as const } : {}),
    htmlLabels: html,
    flowchart: { htmlLabels: html, curve: "basis" as const },
    themeVariables: {
      darkMode: opts.dark ?? false,
      fontFamily,
      background: t.canvas,
      primaryColor: t.card,
      primaryTextColor: t.text,
      primaryBorderColor: t.border,
      secondaryColor: t.canvas,
      tertiaryColor: t.canvas,
      lineColor: t.muted,
      textColor: t.text,
      mainBkg: t.card,
      nodeBorder: t.border,
      clusterBkg: t.canvas,
      clusterBorder: t.border,
      edgeLabelBackground: t.card,
      noteBkgColor: t.card,
      noteTextColor: t.text,
      noteBorderColor: t.accent,
      actorBkg: t.card,
      actorBorder: t.border,
      actorTextColor: t.text,
      signalColor: t.muted,
      signalTextColor: t.text,
    },
  };
}

const STROKE = 1.5;
const RADIUS = 8;

/**
 * Limpia el SVG de Mermaid para que se parezca a `ShapeNode` (RF-7): esquinas redondeadas en los nodos rectangulares,
 * trazo uniforme y sin el ancho fijo que impide que se adapte al bloque. Solo toca atributos: no añade nodos ni scripts.
 */
export function normalizeMermaidSvg(svg: string): string {
  return svg
    // El SVG se adapta al ancho del bloque; el `viewBox` conserva la proporción.
    .replace(/<svg\b([^>]*?)\swidth="100%"/, "<svg$1")
    .replace(/<svg\b([^>]*?)\sstyle="max-width:[^"]*"/, "<svg$1")
    // Rectángulos de nodo sin radio: se redondean.
    .replace(/<rect\b(?![^>]*\brx=)([^>]*\bclass="[^"]*\b(?:basic|label-container|node)\b[^"]*"[^>]*?)(\/?)>/g, `<rect rx="${RADIUS}" ry="${RADIUS}"$1$2>`)
    // Trazo uniforme en formas y conectores.
    .replace(/stroke-width="[\d.]+(?:px)?"/g, `stroke-width="${STROKE}"`)
    .replace(/stroke-width:\s*[\d.]+px/g, `stroke-width:${STROKE}px`);
}
