// Parser puro y seguro de formato inline ligero en nodos de diagrama (Spec 017, T-005).
// Soporta **negrita**, *cursiva* y `código` sin HTML ni riesgo de inyección.

export type InlineRunKind = "plain" | "bold" | "italic" | "code";
export type InlineRun = { kind: InlineRunKind; text: string };

const INLINE_RE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;

/** Divide una línea o texto en segmentos tipográficos seguros. */
export function parseInlineRuns(text: string): InlineRun[] {
  if (!text) return [];
  const runs: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) runs.push({ kind: "plain", text: text.slice(last, idx) });
    const token = m[0];
    if (token.startsWith("`")) {
      runs.push({ kind: "code", text: token.slice(1, -1) });
    } else if (token.startsWith("**")) {
      runs.push({ kind: "bold", text: token.slice(2, -2) });
    } else {
      runs.push({ kind: "italic", text: token.slice(1, -1) });
    }
    last = idx + token.length;
  }
  if (last < text.length) runs.push({ kind: "plain", text: text.slice(last) });
  return runs;
}

/** Elimina los delimitadores de formato ligero para búsqueda, exportación de texto o etiquetas accesibles. */
export function stripInlineFormat(text: string): string {
  return parseInlineRuns(text).map((r) => r.text).join("");
}
