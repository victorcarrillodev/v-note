// Correcciones de redacción sin diccionario: palabra repetida, espacios y mayúscula tras punto.
import { protectedSpans } from "./skip";

export type RuleKind = "repeated" | "spacing" | "capital";
export interface RuleFinding { text: string; start: number; end: number; kind: RuleKind; suggestions: string[] }

// Repeticiones legítimas (risas, énfasis, «had had»).
const REPEAT_OK = new Set(["no", "sí", "si", "ya", "muy", "tan", "ja", "je", "ha", "ah", "oh", "bye", "so", "very", "had", "that"]);
// Abreviaturas de 4+ letras tras las que un punto no cierra la oración.
const ABBREV = new Set(["aprox", "págs", "depto", "admon", "apdo", "atte"]);
const NB = "(?<![\\p{L}\\p{N}_.@/])"; // inicio de palabra, sin ser parte de un dominio o ruta

const RULES: Array<{ kind: RuleKind; re: RegExp; fix: (m: RegExpMatchArray) => string; ok?: (m: RegExpMatchArray) => boolean }> = [
  { kind: "repeated", re: new RegExp(`${NB}(\\p{L}{2,})[ \\t]+\\1(?![\\p{L}\\p{N}_])`, "giu"), fix: (m) => m[1]!, ok: (m) => !REPEAT_OK.has(m[1]!.toLowerCase()) },
  { kind: "spacing", re: /\S+ {2,}(?=\S)/gu, fix: (m) => `${m[0].trimEnd()} ` },
  { kind: "spacing", re: /[\p{L}\p{N}][ \t]+[,;.!](?=\s|$)/gu, fix: (m) => m[0][0]! + m[0].slice(-1) },
  { kind: "spacing", re: new RegExp(`${NB}\\p{L}{2,}[,;]\\p{L}{2,}`, "gu"), fix: (m) => m[0].replace(/[,;]/, "$& ") },
  { kind: "spacing", re: new RegExp(`${NB}\\p{Ll}{2,}[.!?]\\p{Lu}\\p{L}*`, "gu"), fix: (m) => m[0].replace(/[.!?]/, "$& ") },
  {
    kind: "capital",
    re: new RegExp(`${NB}(\\p{L}{4,})\\.([ \\t]+)(\\p{Ll}\\p{L}*)`, "gu"),
    fix: (m) => `${m[1]}.${m[2]}${m[3]![0]!.toUpperCase()}${m[3]!.slice(1)}`,
    ok: (m) => !ABBREV.has(m[1]!.toLowerCase()),
  },
];

export function analyzeTextRules(text: string): RuleFinding[] {
  const spans = protectedSpans(text);
  const out: RuleFinding[] = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (r.ok && !r.ok(m)) continue;
      if (spans.some(([s, e]) => start < e && s < end)) continue;
      out.push({ text: m[0], start, end, kind: r.kind, suggestions: [r.fix(m)] });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
