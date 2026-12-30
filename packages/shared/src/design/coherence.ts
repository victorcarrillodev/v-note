// Puertas de coherencia (spec 011): cuentan, por archivo, lo que se salta el sistema de diseño.
// Mismo contrato que `looseValues`: línea base por archivo que solo puede encogerse.
export const RULES = ["undefinedVar", "twScale", "rawControl", "ownOverlay", "rawZIndex", "inlineVisual", "titleTooltip"] as const;
export type Rule = (typeof RULES)[number];

export const RULE_HELP: Record<Rule, string> = {
  undefinedVar: "variable CSS que no está definida en ningún sitio: el navegador la ignora (usa los tokens de tokens.css)",
  twScale: "escala por defecto de Tailwind (text-sm, rounded, rounded-md, duration-150, shadow-lg, colores de paleta), sombras/rgb literales, alias heredados (--bg/--selected) o ring-[var(--c-danger)]: usa --text-*-size, --radius-*, --motion-*, --elevation-*, --text-shadow-* y --c-*",
  rawControl: "<button>/<input>/<select>/<textarea> crudo: usa Button, IconButton, TextField, TextArea o Select de @vnote/shared/design",
  ownOverlay: "modal o capa propia (fixed inset-0, role=dialog, aria-modal): usa Dialog, ConfirmDialog o Drawer",
  rawZIndex: "z-index numérico: usa las capas del sistema (--z-*)",
  titleTooltip: "atributo title en un elemento nativo como tooltip: usa Tooltip o IconButton (el title no sale con teclado ni en táctil)",
  inlineVisual: "style={{}} con color, borde, tipografía o espaciado literal: usa clases con tokens (los valores calculados de geometría o de datos del usuario sí se permiten)",
};

const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const count = (t: string, re: RegExp) => (t.match(re) ?? []).length;

/** Nombres de variables CSS que declara un texto (`--x:` en CSS, `"--x":` o `{ "--x": … }` en estilos en línea). */
export function declaredVars(text: string): string[] {
  const decl = [...text.matchAll(/(?:^|[\s;{"'`])(--[a-zA-Z0-9_-]+)["'`]?\s*:/g)].map((m) => m[1]!);
  const assigned = [...text.matchAll(/\[\s*["'`](--[a-zA-Z0-9_-]+)["'`]\s*\]\s*=(?!=)/g)].map((m) => m[1]!); // vars["--x"] = …
  return [...decl, ...assigned];
}

// Variables que aportan librerías externas (BlockNote, Mantine, Tailwind, Radix): no son nuestras.
const EXTERNAL_VAR = /^--(?:bn|mantine|tw|radix)-/;

/** Usos de `var(--x)` sin respaldo cuyo `--x` no está declarado en `defined`. */
export function undefinedVars(text: string, defined: ReadonlySet<string>): number {
  const t = stripComments(text);
  let n = 0;
  for (const m of t.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) if (!defined.has(m[1]!) && !EXTERNAL_VAR.test(m[1]!)) n++;
  return n;
}

// Propiedades visuales: con un valor literal (texto o número) o sin variable de diseño, el estilo debería ser una clase con tokens.
const VISUAL_PROP = /\b(?:color|background(?:Color)?|border(?:Color|Width|Radius|Style)?|boxShadow|fontSize|fontWeight|fontFamily|lineHeight|padding[A-Za-z]*|margin[A-Za-z]*|gap)\s*:\s*("[^"]*"|'[^']*'|`[^`$]*`|-?\d+(?:\.\d+)?)\s*(?=[,}])/g;
function inlineVisual(t: string): number {
  let n = 0;
  for (const m of t.matchAll(/style=\{\{([^}]*)\}\}/g)) for (const p of `${m[1]!}}`.matchAll(VISUAL_PROP)) if (!p[1]!.includes("var(")) n++;
  return n;
}

const CLASS_HINT = /(?<![\w-])(?:flex|grid|border|px-|py-|p-|h-|w-|min-h-|min-w-|truncate|cursor-|bg-\[|text-\[|hover:|focus:|data-\[)/;
/** Cuenta `rounded` sin token únicamente dentro de literales de clases de Tailwind (no en identificadores JS ni en prosa). */
function bareRounded(t: string): number {
  let n = 0;
  for (const m of t.matchAll(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g)) {
    const body = m[0].slice(1, -1);
    if (!CLASS_HINT.test(body)) continue;
    n += (body.match(/(?<![\w.-])rounded(?![\w-:])/g) ?? []).length;
  }
  return n;
}

const PALETTE = "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone";
/** Cuenta, por regla, las infracciones de un archivo de interfaz (TSX/TS/CSS). */
export function scanCoherence(text: string, defined: ReadonlySet<string>): Record<Rule, number> {
  const t = stripComments(text);
  return {
    undefinedVar: undefinedVars(text, defined),
    twScale:
      bareRounded(t) +
      count(t, /(?<![\w-])duration-\d+(?![\w-])/g) +
      count(t, /(?<![\w-])ring-\[var\(--c-danger\)\]/g) +
      count(t, /var\(--(?:bg|fg|border|hover|selected)\b/g) +
      count(t, /(?<![\w-])shadow-\[(?!var\(--elevation-)/g) +
      count(t, /\[text-shadow:(?!var\(--text-shadow-)/g) +
      count(t, /(?<![a-zA-Z0-9-])rgba?\s*\(/g) +
      count(t, /(?<![\w-])text-(?:xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/g) +
      count(t, /(?<![\w-])rounded(?:-[trbl]{1,2})?-(?:sm|md|lg|xl|2xl|3xl)(?![\w-])/g) +
      count(t, /(?<![\w-])shadow(?:-(?:sm|md|lg|xl|2xl|inner))?(?![\w-])/g) +
      count(t, new RegExp(`(?<![\\w-])(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline)-(?:(?:${PALETTE})-\\d{2,3}|white|black)(?![\\w-])`, "g")),
    rawControl: count(t, /<(?:button|input|select|textarea)(?=[\s>/])/g),
    ownOverlay: count(t, /fixed inset-0|role="(?:alert)?dialog"|aria-modal/g),
    rawZIndex: count(t, /(?<![\w-])-?z-(?:\d+|\[\d+\])(?![\w-])|zIndex:\s*\d+/g),
    inlineVisual: inlineVisual(t),
    titleTooltip: count(t, /<(?:button|a|span|div|img|li|p|label|input|svg)\b(?:[^<>]|=>)*?\stitle=/g),
  };
}
