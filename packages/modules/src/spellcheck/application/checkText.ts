import type { Language } from "../domain/languages";
import { checkableWords } from "../domain/skip";
import { isEnglishLang, isSpanishLang } from "../domain/spellSettings";
import { analyzeSpanishQuestions } from "../domain/spanishQuestions";
import { analyzeSpanishDoubts } from "../domain/spanishDoubts";
import type { SpellEngine } from "../ports/spellEngine";
import type { PersonalDictionary } from "./personalDictionary";

export type SpellKind = "spelling" | "doubt" | "english" | "question";

export interface Misspelling {
  text: string;
  start: number;
  end: number;
  kind?: SpellKind;
  suggestions?: string[];
  isError?: boolean;
}

export interface CheckDeps {
  engine: SpellEngine;
  personal: PersonalDictionary;
  langs: readonly Language[];
  pageId: string;
  primaryLang?: Language;
  englishLangs?: readonly Language[];
  allowEnglish?: boolean;
}

const MAX_SUGGESTIONS = 5;

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Analiza un texto y clasifica hallazgos: ortografía, duda, posible inglés y redacción de preguntas. */
export async function analyzeText(
  text: string,
  { engine, personal, langs, pageId, primaryLang, englishLangs, allowEnglish = true }: CheckDeps,
): Promise<Misspelling[]> {
  if (langs.length === 0) return [];

  const primary = primaryLang && langs.includes(primaryLang)
    ? primaryLang
    : (langs.find(isSpanishLang) ?? langs[0]!);
  const spanishPrimary = isSpanishLang(primary);

  const primaryGroup = spanishPrimary
    ? langs.filter((l) => !isEnglishLang(l))
    : langs;
  const activePrimaryGroup = primaryGroup.length ? primaryGroup : [primary];

  const enGroup = englishLangs
    ? [...englishLangs]
    : (spanishPrimary ? langs.filter(isEnglishLang) : []);

  const candidates = checkableWords(text).filter((t) => !personal.isIgnored(t.text, pageId));
  const unique = [...new Set(candidates.map((t) => t.text))];

  const allToCheck = [...new Set([...activePrimaryGroup, ...enGroup])];
  const known = new Map<Language, Map<string, boolean>>();
  for (const l of allToCheck) {
    const res = await engine.check(l, unique);
    known.set(l, new Map(unique.map((w, i) => [w, res[i] ?? true])));
  }

  const findings: Misspelling[] = [];

  // 1. Reglas de preguntas y dudas contextuales en español
  const specialSpans: { start: number; end: number }[] = [];
  if (spanishPrimary) {
    for (const q of analyzeSpanishQuestions(text)) {
      if (personal.isIgnored(q.text, pageId)) continue;
      findings.push({
        text: q.text,
        start: q.start,
        end: q.end,
        kind: "question",
        suggestions: q.suggestions,
        isError: true,
      });
      if (q.reason === "interrogativeAccent" || q.reason === "lowercase") {
        specialSpans.push({ start: q.start, end: q.end });
      }
    }
    for (const d of analyzeSpanishDoubts(text)) {
      if (personal.isIgnored(d.text, pageId)) continue;
      findings.push({
        text: d.text,
        start: d.start,
        end: d.end,
        kind: "doubt",
        suggestions: d.suggestions,
        isError: true,
      });
      specialSpans.push({ start: d.start, end: d.end });
    }
  }

  // 2. Clasificación por palabra
  const suggestCache = new Map<string, string[]>();
  for (const t of candidates) {
    if (specialSpans.some((s) => overlaps(t, s))) continue;

    const knownInPrimary = activePrimaryGroup.some((l) => known.get(l)?.get(t.text) ?? true);
    if (knownInPrimary) continue;

    const knownInEnglish = enGroup.length > 0 && enGroup.some((l) => known.get(l)?.get(t.text) ?? false);
    if (knownInEnglish) {
      findings.push({
        text: t.text,
        start: t.start,
        end: t.end,
        kind: "english",
        suggestions: [],
        isError: !allowEnglish,
      });
      continue;
    }

    let suggestions = suggestCache.get(t.text);
    if (!suggestions) {
      suggestions = await suggestFor(t.text, activePrimaryGroup, engine);
      suggestCache.set(t.text, suggestions);
    }

    findings.push({
      text: t.text,
      start: t.start,
      end: t.end,
      kind: suggestions.length > 0 ? "spelling" : "doubt",
      suggestions,
      isError: true,
    });
  }

  return findings.sort((a, b) => a.start - b.start);
}

/** Devuelve únicamente los hallazgos considerados errores (excluye inglés permitido). */
export async function checkText(text: string, deps: CheckDeps): Promise<Misspelling[]> {
  const all = await analyzeText(text, deps);
  return all.filter((f) => f.isError !== false);
}

// Las sugerencias son caras: se piden solo cuando se necesitan.
export async function suggestFor(word: string, langs: readonly Language[], engine: SpellEngine): Promise<string[]> {
  const lists = await Promise.all(langs.map((l) => engine.suggest(l, word)));
  return [...new Set(lists.flat())].slice(0, MAX_SUGGESTIONS);
}
