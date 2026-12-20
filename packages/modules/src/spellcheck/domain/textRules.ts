// Correcciones de redacción sin diccionario: palabra repetida, espacios y mayúscula inicial / tras punto.
import { overlapsProtected, protectedSpans } from "./skip";
import { capitalizeSentenceStart, shouldCapitalizeAt } from "./sentenceStart";

export type RuleKind = "repeated" | "spacing" | "capital";
export interface RuleFinding { text: string; start: number; end: number; kind: RuleKind; suggestions: string[] }

// Repeticiones legítimas (risas, énfasis, «had had»).
const REPEAT_OK = new Set(["no", "sí", "si", "ya", "muy", "tan", "ja", "je", "ha", "ah", "oh", "bye", "so", "very", "had", "that"]);
const NB = "(?<![\\p{L}\\p{N}_.@/])"; // inicio de palabra, sin ser parte de un dominio o ruta

const RULES: Array<{ kind: RuleKind; re: RegExp; fix: (m: RegExpMatchArray) => string; ok?: (m: RegExpMatchArray, text: string) => boolean }> = [
  { kind: "repeated", re: new RegExp(`${NB}(\\p{L}{2,})[ \\t]+\\1(?![\\p{L}\\p{N}_])`, "giu"), fix: (m) => m[1]!, ok: (m) => !REPEAT_OK.has(m[1]!.toLowerCase()) },
  { kind: "spacing", re: /\S+ {2,}(?=\S)/gu, fix: (m) => `${m[0].trimEnd()} ` },
  { kind: "spacing", re: /[\p{L}\p{N}][ \t]+[,;.!](?=\s|$)/gu, fix: (m) => m[0][0]! + m[0].slice(-1) },
  { kind: "spacing", re: new RegExp(`${NB}\\p{L}{2,}[,;]\\p{L}{2,}`, "gu"), fix: (m) => m[0].replace(/[,;]/, "$& ") },
  { kind: "spacing", re: new RegExp(`${NB}\\p{Ll}{2,}[.!?]\\p{Lu}\\p{L}*`, "gu"), fix: (m) => m[0].replace(/[.!?]/, "$& ") },
  {
    kind: "capital",
    re: new RegExp(`${NB}(\\p{L}{2,})\\.([ \\t]+)(\\p{Ll}\\p{L}*)`, "gu"),
    fix: (m) => `${m[1]}.${m[2]}${m[3]![0]!.toUpperCase()}${m[3]!.slice(1)}`,
    ok: (m, text) => shouldCapitalizeAt(text.slice(0, m.index! + m[1]!.length + 1 + m[2]!.length), false),
  },
];

export function analyzeTextRules(text: string, opts?: { allowBlockStart?: boolean }): RuleFinding[] {
  const spans = protectedSpans(text);
  const out: RuleFinding[] = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (r.ok && !r.ok(m, text)) continue;
      if (overlapsProtected(start, end, spans)) continue;
      out.push({ text: m[0], start, end, kind: r.kind, suggestions: [r.fix(m)] });
    }
  }
  if (opts?.allowBlockStart) {
    const m = /^([\s¿¡"«“(]*)([\p{Ll}][\p{L}'’]*)/u.exec(text);
    if (m) {
      const start = m[1]!.length;
      const word = m[2]!;
      const end = start + word.length;
      const sep = text[end] ?? " ";
      if (!overlapsProtected(start, end, spans)) {
        const cap = capitalizeSentenceStart(word, m[1]!, true, sep);
        if (cap) out.push({ text: word, start, end, kind: "capital", suggestions: [cap] });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
