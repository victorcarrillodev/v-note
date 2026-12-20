import { overlapsProtected, protectedSpans } from "./skip";

export interface DoubtFinding {
  text: string;
  start: number;
  end: number;
  suggestions: string[];
}

interface DoubtRule {
  pattern: RegExp;
  replace: (match: string) => string[];
}

const DOUBT_RULES: DoubtRule[] = [
  { pattern: /\bhaber\s+si\b/giu, replace: (m) => [m[0] === "H" ? "A ver si" : "a ver si"] },
  { pattern: /\ba\s+ber\b/giu, replace: (m) => [m[0] === "A" ? "A ver" : "a ver"] },
  { pattern: /\biva\s+a\b/giu, replace: (m) => [m[0] === "I" ? "Iba a" : "iba a"] },
  { pattern: /\bosea\b/giu, replace: (m) => [m[0] === "O" ? "O sea" : "o sea"] },
  { pattern: /\bhecho\s+de\s+menos\b/giu, replace: (m) => [m[0] === "H" ? "Echo de menos" : "echo de menos"] },
  { pattern: /\ba\s+si\s+mismo\b/giu, replace: () => ["así mismo", "a sí mismo"] },
];

/** Detecta expresiones frecuentes en español que suelen generar duda ortográfica. */
export function analyzeSpanishDoubts(text: string): DoubtFinding[] {
  const spans = protectedSpans(text);
  const out: DoubtFinding[] = [];
  for (const rule of DOUBT_RULES) {
    for (const m of text.matchAll(rule.pattern)) {
      const start = m.index!;
      const matchText = m[0]!;
      const end = start + matchText.length;
      if (overlapsProtected(start, end, spans)) continue;
      out.push({
        text: matchText,
        start,
        end,
        suggestions: rule.replace(matchText),
      });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
