import type { Language } from "../domain/languages";
import type { Misspelling, SpellKind } from "../domain/misspelled";
import { checkableWords } from "../domain/skip";
import { normalizeWord } from "../domain/wordList";
import { isEnglishLang, isSpanishLang } from "../domain/spellSettings";
import { analyzeSpanishQuestions } from "../domain/spanishQuestions";
import { analyzeSpanishDoubts } from "../domain/spanishDoubts";
import { analyzeSpanishExclamations } from "../domain/spanishExclamations";
import { analyzeSpanishGrammar } from "../domain/spanishGrammar";
import { analyzeEnglishGrammar } from "../domain/englishGrammar";
import { detectFragments } from "../domain/languageDetect";
import { isMexicanism } from "../domain/mexicanisms";
import { isTechWord, suggestTechWords } from "../domain/techVocabulary";
import { editDistance, rankSuggestions } from "../domain/rankSuggestions";
import { mergeFindings, type ExternalFindingInput } from "../domain/mergeFindings";
import { analyzeTextRules } from "../domain/textRules";
import { autoCorrectWord, SAFE_CORRECTIONS_ES } from "../domain/autoCorrect";
import { suggestSplits } from "./joinedWords";
import type { SpellEngine } from "../ports/spellEngine";
import type { GrammarEngine } from "../ports/grammarEngine";
import type { PersonalDictionary } from "./personalDictionary";

export type { SpellKind, Misspelling };

export interface CheckDeps {
  engine: SpellEngine;
  personal: PersonalDictionary;
  langs: readonly Language[];
  pageId: string;
  primaryLang?: Language;
  englishLangs?: readonly Language[];
  allowEnglish?: boolean;
  allowBlockStart?: boolean;
  grammarEngine?: GrammarEngine;
  allowCloud?: boolean;
  forceLang?: "es" | "en";
  extraIgnored?: ReadonlySet<string>;
}

const MAX_SUGGESTIONS = 5;

/** Palabras válidas en inglés que chocan con español sin tilde: en oración española se marcan como error (R1). */
export const SPANISH_ACCENT_COLLISIONS: ReadonlySet<string> = new Set([
  "conclusion", "decision", "version", "extension", "dimension", "revision", "precision",
  "division", "fusion", "confusion", "region", "opinion", "union", "religion", "television",
  "tension", "pension", "mansion", "invasion", "evasion", "colision", "provisional", "util",
  "modulo", "indices", "sera",
]);

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

const bare = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Analiza un texto de forma bilingüe por fragmento: ortografía, vocabulario técnico, gramática y dudas. */
export async function analyzeText(
  text: string,
  {
    engine,
    personal,
    langs,
    pageId,
    primaryLang,
    englishLangs,
    allowEnglish = true,
    allowBlockStart = false,
    grammarEngine,
    allowCloud = false,
    forceLang,
    extraIgnored,
  }: CheckDeps,
): Promise<Misspelling[]> {
  if (langs.length === 0) return [];

  const primary = forceLang === "es"
    ? (langs.find(isSpanishLang) ?? "es-MX")
    : forceLang === "en"
      ? (langs.find(isEnglishLang) ?? "en-US")
      : primaryLang && langs.includes(primaryLang)
        ? primaryLang
        : (langs.find(isSpanishLang) ?? langs[0]!);
  const spanishPrimary = isSpanishLang(primary);
  const effectiveAllowEnglish = forceLang === "es" ? false : allowEnglish;

  const primaryGroup = spanishPrimary
    ? langs.filter((l) => !isEnglishLang(l))
    : langs;
  const activePrimaryGroup = primaryGroup.length ? primaryGroup : [primary];

  const enGroup = englishLangs && englishLangs.length > 0
    ? [...englishLangs]
    : (spanishPrimary ? langs.filter(isEnglishLang) : activePrimaryGroup);

  const isIgnoredAt = (word: string, offset: number) =>
    Boolean(extraIgnored?.has(normalizeWord(word)))
    || personal.has(word) // lo agregado a mano vale siempre, aunque lleve etiqueta «en» y el inglés esté apagado
    || personal.isOccurrenceIgnored(word, pageId, offset);

  const candidates = checkableWords(text).filter((t) => !isIgnoredAt(t.text, t.start));
  const unique = [...new Set(candidates.map((t) => t.text))];

  const allToCheck = [...new Set([...activePrimaryGroup, ...enGroup])];
  const known = new Map<Language, Map<string, boolean>>();
  for (const l of allToCheck) {
    const res = await engine.check(l, unique.map((w) => w.normalize("NFC"))); // los diccionarios están en NFC
    known.set(l, new Map(unique.map((w, i) => [w, res[i] ?? true])));
  }

  const fragments = forceLang
    ? [{ start: 0, end: text.length, text, lang: forceLang }]
    : detectFragments(text, spanishPrimary ? "es" : "en");
  const langAt = (pos: number): "es" | "en" => {
    const frag = fragments.find((f) => pos >= f.start && pos < f.end);
    return frag?.lang ?? (spanishPrimary ? "es" : "en");
  };

  let findings: Misspelling[] = [];
  const specialSpans: { start: number; end: number }[] = [];
  const externalFindings: ExternalFindingInput[] = [];

  // 1. Reglas contextuales por fragmento
  for (const frag of fragments) {
    const treatAsEnglish = effectiveAllowEnglish && (frag.lang === "en" || !spanishPrimary);
    if (treatAsEnglish && (!spanishPrimary || frag.lang === "en")) {
      for (const eg of analyzeEnglishGrammar(frag.text)) {
        const start = frag.start + eg.start;
        const end = frag.start + eg.end;
        if (isIgnoredAt(eg.text, start)) continue;
        findings.push({
          text: eg.text,
          start,
          end,
          kind: eg.kind ?? "grammar",
          suggestions: eg.suggestions,
          isError: true,
        });
        specialSpans.push({ start, end });
      }
      if (grammarEngine) {
        const enLang = enGroup[0] ?? "en-US";
        const ext = await grammarEngine.check({ text: frag.text, lang: enLang, allowCloud: false, mode: "local" }).catch(() => []);
        for (const item of ext) {
          const start = frag.start + item.start;
          const end = frag.start + item.end;
          if (isIgnoredAt(item.text, start)) continue;
          externalFindings.push({ ...item, start, end });
        }
      }
      continue;
    }

    if (!spanishPrimary) continue;
    for (const q of analyzeSpanishQuestions(frag.text)) {
      const start = frag.start + q.start;
      const end = frag.start + q.end;
      if (isIgnoredAt(q.text, start)) continue;
      findings.push({ text: q.text, start, end, kind: "question", suggestions: q.suggestions, isError: true });
      if (q.reason === "interrogativeAccent" || q.reason === "lowercase") specialSpans.push({ start, end });
    }
    for (const x of analyzeSpanishExclamations(frag.text)) {
      const start = frag.start + x.start;
      const end = frag.start + x.end;
      if (isIgnoredAt(x.text, start)) continue;
      findings.push({ text: x.text, start, end, kind: "question", suggestions: x.suggestions, isError: true });
    }
    for (const g of analyzeSpanishGrammar(frag.text)) {
      const start = frag.start + g.start;
      const end = frag.start + g.end;
      if (isIgnoredAt(g.text, start)) continue;
      findings.push({
        text: g.text,
        start,
        end,
        kind: g.kind ?? "grammar",
        suggestions: g.suggestions,
        isError: true,
      });
    }
    for (const d of analyzeSpanishDoubts(frag.text)) {
      const start = frag.start + d.start;
      const end = frag.start + d.end;
      if (isIgnoredAt(d.text, start)) continue;
      findings.push({ text: d.text, start, end, kind: "doubt", suggestions: d.suggestions, isError: true });
      specialSpans.push({ start, end });
    }
  }

  // Redacción sin diccionario (repetidas, espacios, mayúscula inicial/tras punto).
  for (const r of analyzeTextRules(text, { allowBlockStart })) {
    if (isIgnoredAt(r.text, r.start)) continue;
    findings.push({ ...r, isError: true });
  }

  // 2. Clasificación por palabra
  const suggestCache = new Map<string, string[]>();
  const enSuggestCache = new Map<string, string[]>();
  const splitCache = new Map<string, string[]>();

  const getPrimarySuggestions = async (word: string): Promise<string[]> => {
    let s = suggestCache.get(word);
    if (!s) {
      s = await suggestFor(word, activePrimaryGroup, engine);
      suggestCache.set(word, s);
    }
    return s;
  };
  const getEnSuggestions = async (word: string): Promise<string[]> => {
    let s = enSuggestCache.get(word);
    if (!s) {
      s = enGroup.length > 0 ? await suggestFor(word, enGroup, engine) : [];
      enSuggestCache.set(word, s);
    }
    return s;
  };

  for (const t of candidates) {
    if (specialSpans.some((s) => overlaps(t, s))) continue;
    const lower = t.text.toLowerCase();
    const fragLang = langAt(t.start);
    const inEnglishFragment = !spanishPrimary || (effectiveAllowEnglish && fragLang === "en");

    // En fragmento inglés: revisar contra diccionarios ingleses + vocabulario técnico.
    if (inEnglishFragment && enGroup.length > 0) {
      if (isTechWord(lower)) continue;
      const knownInEn = enGroup.some((l) => known.get(l)?.get(t.text) ?? false);
      if (knownInEn) continue;
      const enRaw = await getEnSuggestions(t.text);
      const techCands = suggestTechWords(t.text);
      const ranked = rankSuggestions(t.text, [...enRaw, ...techCands], MAX_SUGGESTIONS);
      findings.push({
        text: t.text,
        start: t.start,
        end: t.end,
        kind: ranked.length > 0 ? "spelling" : "doubt",
        suggestions: ranked,
        isError: true,
      });
      continue;
    }

    // Fragmento español
    if (isMexicanism(t.text)) continue;
    const collidesEsEn = SPANISH_ACCENT_COLLISIONS.has(lower);

    if (!collidesEsEn && isTechWord(lower)) {
      if (!effectiveAllowEnglish) {
        findings.push({ text: t.text, start: t.start, end: t.end, kind: "english", suggestions: [], isError: true });
      }
      continue;
    }

    const knownInPrimary = activePrimaryGroup.some((l) => known.get(l)?.get(t.text) ?? true);
    const safeEsFix = spanishPrimary && Object.prototype.hasOwnProperty.call(SAFE_CORRECTIONS_ES, lower)
      ? autoCorrectWord(t.text, { englishContext: false })
      : undefined;
    if (knownInPrimary && !safeEsFix) continue;
    if (knownInPrimary && safeEsFix) {
      findings.push({
        text: t.text,
        start: t.start,
        end: t.end,
        kind: "spelling",
        suggestions: [safeEsFix],
        isError: true,
      });
      continue;
    }

    // R1: si choca con español sin tilde, dentro de oración española SIEMPRE se trata como error español.
    const knownInEnglish = !collidesEsEn && enGroup.length > 0 && enGroup.some((l) => known.get(l)?.get(t.text) ?? false);
    if (knownInEnglish) {
      findings.push({
        text: t.text,
        start: t.start,
        end: t.end,
        kind: "english",
        suggestions: [],
        isError: !effectiveAllowEnglish,
      });
      continue;
    }

    const primarySugs = await getPrimarySuggestions(t.text);
    const hasClosePrimary = primarySugs.some((s) => editDistance(t.text, s) <= 1);
    const accentOnly = primarySugs.some((s) => s !== t.text && bare(s) === bare(t.text));

    let splits = accentOnly ? [] : splitCache.get(t.text);
    if (!splits) {
      splits = await suggestSplits(t.text, activePrimaryGroup, engine);
      splitCache.set(t.text, splits);
    }

    let extraEnSugs: string[] = [];
    if (effectiveAllowEnglish && !collidesEsEn && !hasClosePrimary && splits.length === 0) {
      extraEnSugs = await getEnSuggestions(t.text);
    }
    const techCands = effectiveAllowEnglish && !collidesEsEn && !accentOnly && !hasClosePrimary && splits.length === 0
      ? suggestTechWords(t.text)
      : [];

    const ranked = rankSuggestions(
      t.text,
      [...(safeEsFix ? [safeEsFix] : []), ...splits, ...primarySugs, ...extraEnSugs, ...techCands],
      MAX_SUGGESTIONS,
    );
    findings.push({
      text: t.text,
      start: t.start,
      end: t.end,
      kind: splits.length > 0 ? "joined" : ranked.length > 0 ? "spelling" : "doubt",
      suggestions: ranked,
      isError: true,
    });
  }

  // 3. Fusión con motor gramatical externo opcional (Harper local + LanguageTool Cloud si allowCloud)
  if (grammarEngine && allowCloud) {
    const ext = await grammarEngine.check({ text, lang: primary, allowCloud: true, mode: "cloud" }).catch(() => []);
    for (const item of ext) {
      if (isIgnoredAt(item.text, item.start)) continue;
      externalFindings.push(item);
    }
  }
  if (externalFindings.length > 0) {
    findings = mergeFindings(findings, externalFindings);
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
  const lists = await Promise.all(langs.map((l) => engine.suggest(l, word.normalize("NFC"))));
  return rankSuggestions(word, lists.flat(), MAX_SUGGESTIONS);
}
