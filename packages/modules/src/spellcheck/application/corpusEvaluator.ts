// T-017 (Spec 016): evaluador del corpus de calidad (recall, falsos positivos y sugerencia esperada).
import type { ErrorCorpusCase } from "../domain/corpusFixtures";
import type { Language } from "../domain/languages";
import type { SpellEngine } from "../ports/spellEngine";
import { checkText } from "./checkText";
import { PersonalDictionary } from "./personalDictionary";

export interface CorpusMetrics {
  cleanCount: number;
  falsePositives: number;
  falsePositiveDetails: Array<{ text: string; findings: string[] }>;
  errorCount: number;
  hits: number;
  recall: number;
  misses: Array<{ text: string; expected: string[]; got: string[] }>;
  badSuggestions: Array<{ text: string; target: string; want: string; got: string[] }>;
}

const emptyStore = { read: async () => [], write: async () => {} };

export async function evaluateCorpus(
  engine: SpellEngine,
  clean: readonly string[],
  errors: readonly ErrorCorpusCase[],
  langs: readonly Language[] = ["es-MX", "en-US"],
): Promise<CorpusMetrics> {
  const personal = new PersonalDictionary(emptyStore);
  await personal.load();

  const falsePositiveDetails: Array<{ text: string; findings: string[] }> = [];
  for (const text of clean) {
    const found = await checkText(text, {
      engine,
      personal,
      langs,
      primaryLang: "es-MX",
      englishLangs: ["en-US"],
      allowEnglish: true,
      allowBlockStart: false,
      pageId: "corpus",
    });
    if (found.length > 0) {
      falsePositiveDetails.push({ text, findings: found.map((f) => `${f.kind ?? "err"}:${f.text}`) });
    }
  }

  let hits = 0;
  const misses: Array<{ text: string; expected: string[]; got: string[] }> = [];
  const badSuggestions: Array<{ text: string; target: string; want: string; got: string[] }> = [];

  for (const c of errors) {
    const found = await checkText(c.text, {
      engine,
      personal,
      langs,
      primaryLang: "es-MX",
      englishLangs: ["en-US"],
      allowEnglish: true,
      allowBlockStart: false,
      pageId: "corpus",
    });
    const texts = found.map((f) => f.text);
    const allMatched = c.expected.every((exp) => found.some((f) => f.text === exp || f.text.includes(exp)));
    if (allMatched) hits++;
    else misses.push({ text: c.text, expected: c.expected, got: texts });

    if (c.mustSuggest) {
      for (const [target, want] of Object.entries(c.mustSuggest)) {
        const hit = found.find((f) => f.text === target || f.text.includes(target));
        const sugs = hit?.suggestions ?? [];
        if (!sugs.some((s) => s.toLowerCase() === want.toLowerCase())) {
          badSuggestions.push({ text: c.text, target, want, got: sugs });
        }
      }
    }
  }

  return {
    cleanCount: clean.length,
    falsePositives: falsePositiveDetails.length,
    falsePositiveDetails,
    errorCount: errors.length,
    hits,
    recall: errors.length ? hits / errors.length : 1,
    misses,
    badSuggestions,
  };
}
