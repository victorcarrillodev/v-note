// T-013 (Spec 016): reglas gramaticales locales ligeras para fragmentos en inglés.
import { overlapsProtected, protectedSpans } from "./skip";

export interface EnglishGrammarFinding {
  text: string;
  start: number;
  end: number;
  suggestions: string[];
  kind?: "grammar" | "doubt";
}

const keepCase = (orig: string, fix: string) =>
  orig[0] === orig[0]!.toUpperCase() && orig[0] !== orig[0]!.toLowerCase()
    ? fix[0]!.toUpperCase() + fix.slice(1)
    : fix;

const RULES: Array<{ re: RegExp; fix: (m: RegExpMatchArray) => string[]; kind?: "grammar" | "doubt" }> = [
  // Artículo a/an claro
  {
    re: /\b(a)\s+(apple|error|object|array|element|event|instance|interface|option|update|issue|example|integer|operator|argument|attribute|endpoint|hour|honest)\b/gi,
    fix: (m) => [`${keepCase(m[1]!, "an")} ${m[2]}`],
  },
  {
    re: /\b(an)\s+(user|unit|url|uuid|unique|universal|string|number|boolean|button|server|client|system|file|page|block|table|module|function)\b/gi,
    fix: (m) => [`${keepCase(m[1]!, "a")} ${m[2]}`],
  },
  // Modal + of -> have
  {
    re: /\b(should|could|would|must|might)\s+of\b/gi,
    fix: (m) => [`${m[1]} have`],
  },
  // alot -> a lot
  {
    re: /\balot\b/gi,
    fix: (m) => [keepCase(m[0]!, "a lot")],
  },
  // your / its comunes
  {
    re: /\b(your)\s+(welcome|right|wrong|going|doing)\b/gi,
    fix: (m) => [`${keepCase(m[1]!, "you're")} ${m[2]}`],
  },
  {
    re: /\b(its)\s+(a|an|the|not|very|going|been)\b/gi,
    fix: (m) => [`${keepCase(m[1]!, "it's")} ${m[2]}`],
  },
  // Pronombre i en minúscula (sensible a mayúsculas)
  {
    re: /\bi\s+(am|have|had|will|would|should|could|can|think|want|need|know|dont|don't|didnt|didn't|was)\b/g,
    fix: (m) => [`I ${m[1]}`],
  },
];

/** Detecta errores gramaticales claros en fragmentos en inglés. */
export function analyzeEnglishGrammar(text: string): EnglishGrammarFinding[] {
  const spans = protectedSpans(text);
  const out: EnglishGrammarFinding[] = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (overlapsProtected(start, end, spans)) continue;
      out.push({
        text: m[0],
        start,
        end,
        suggestions: r.fix(m),
        ...(r.kind ? { kind: r.kind } : {}),
      });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
