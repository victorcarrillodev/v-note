export interface QuestionFinding {
  text: string;
  start: number;
  end: number;
  suggestions: string[];
  reason: "missingOpen" | "missingClose" | "lowercase" | "interrogativeAccent";
}

const INTERROGATIVE_ACCENT: Record<string, string> = {
  que: "qué",
  quien: "quién",
  quienes: "quiénes",
  cual: "cuál",
  cuales: "cuáles",
  como: "cómo",
  cuando: "cuándo",
  donde: "dónde",
  adonde: "adónde",
  cuanto: "cuánto",
  cuanta: "cuánta",
  cuantos: "cuántos",
  cuantas: "cuántas",
  porque: "por qué",
};

// Palabras que pueden preceder al interrogativo: «¿Por qué…?», «¿Y cómo…?», «¿Pero qué…?».
const PREPOSITIONS = new Set(["a", "de", "en", "con", "por", "para", "hacia", "desde", "hasta", "sobre", "entre", "sin", "tras", "según", "y", "e", "o", "u", "pero", "pues", "entonces", "bueno", "ahora"]);

function preserveCase(original: string, accented: string): string {
  if (!original) return accented;
  if (original === original.toUpperCase()) return accented.toUpperCase();
  if (original[0] === original[0]!.toUpperCase()) {
    return accented[0]!.toUpperCase() + accented.slice(1);
  }
  return accented;
}

function fixLeadingInterrogative(body: string, capitalizeFirst: boolean): string {
  const leadSpace = body.match(/^\s*/)?.[0] ?? "";
  let rest = body.slice(leadSpace.length);
  if (!rest) return body;

  const firstWordMatch = rest.match(/^([\p{L}]+)/u);
  if (firstWordMatch) {
    const w = firstWordMatch[1]!;
    const lower = w.toLowerCase();
    if (INTERROGATIVE_ACCENT[lower]) {
      const fixed = preserveCase(capitalizeFirst ? w[0]!.toUpperCase() + w.slice(1) : w, INTERROGATIVE_ACCENT[lower]!);
      rest = fixed + rest.slice(w.length);
      return leadSpace + rest;
    }
    if (PREPOSITIONS.has(lower)) {
      const afterPrep = rest.slice(w.length);
      const secondMatch = afterPrep.match(/^(\s+)([\p{L}]+)/u);
      if (secondMatch) {
        const w2 = secondMatch[2]!;
        const lower2 = w2.toLowerCase();
        if (INTERROGATIVE_ACCENT[lower2]) {
          const fixedPrep = capitalizeFirst ? w[0]!.toUpperCase() + w.slice(1) : w;
          const fixed2 = preserveCase(w2, INTERROGATIVE_ACCENT[lower2]!);
          return leadSpace + fixedPrep + secondMatch[1]! + fixed2 + afterPrep.slice(secondMatch[0]!.length);
        }
      }
    }
    if (capitalizeFirst && rest[0] !== rest[0]!.toUpperCase()) {
      rest = rest[0]!.toUpperCase() + rest.slice(1);
    }
  }
  return leadSpace + rest;
}

function isUrlQuestionMark(text: string, qIdx: number): boolean {
  const before = text.slice(Math.max(0, qIdx - 60), qIdx);
  if (/https?:\/\/\S*$/i.test(before)) return true;
  const next = text[qIdx + 1];
  return next !== undefined && /[a-zA-Z0-9_=&]/.test(next);
}

export function clauseStartBefore(text: string, idx: number): number {
  let i = idx - 1;
  while (i >= 0) {
    const ch = text[i]!;
    if (ch === "\n" || ch === "." || ch === "!" || ch === "?" || ch === "¿") {
      return i + 1;
    }
    i--;
  }
  return 0;
}

export function isSentenceStart(text: string, idx: number): boolean {
  const before = text.slice(0, idx).trimEnd();
  if (!before) return true;
  const last = before[before.length - 1]!;
  return last === "." || last === "!" || last === "?" || last === "\n"; // tras «:» ambas grafías valen
}

/**
 * Analiza preguntas en español: signos de apertura/cierre (`¿...?`), mayúscula inicial
 * y tilde diacrítica en interrogativos al inicio de la pregunta.
 */
export function analyzeSpanishQuestions(text: string): QuestionFinding[] {
  const out: QuestionFinding[] = [];
  const covered = new Set<number>();

  // 1. Preguntas bien delimitadas `¿... ?`
  const pairedRe = /¿([^¿?\n]+)\?/g;
  for (const m of text.matchAll(pairedRe)) {
    const start = m.index!;
    const end = start + m[0]!.length;
    for (let k = start; k < end; k++) covered.add(k);

    const inner = m[1]!;
    const trimmedOffset = inner.length - inner.trimStart().length;
    const body = inner.slice(trimmedOffset);
    if (!body) continue;

    const sentenceStart = isSentenceStart(text, start);
    const bodyStart = start + 1 + trimmedOffset;
    const firstWordMatch = body.match(/^([\p{L}]+)/u);
    if (firstWordMatch) {
      const w = firstWordMatch[1]!;
      const lower = w.toLowerCase();
      if (INTERROGATIVE_ACCENT[lower]) {
        const fixed = preserveCase(sentenceStart ? w[0]!.toUpperCase() + w.slice(1) : w, INTERROGATIVE_ACCENT[lower]!);
        if (fixed !== w) {
          out.push({
            text: w,
            start: bodyStart,
            end: bodyStart + w.length,
            suggestions: [fixed],
            reason: "interrogativeAccent",
          });
          continue;
        }
      } else if (PREPOSITIONS.has(lower)) {
        const afterPrep = body.slice(w.length);
        const secondMatch = afterPrep.match(/^(\s+)([\p{L}]+)/u);
        if (secondMatch) {
          const w2 = secondMatch[2]!;
          const lower2 = w2.toLowerCase();
          if (INTERROGATIVE_ACCENT[lower2]) {
            const w2Start = bodyStart + w.length + secondMatch[1]!.length;
            const fixed2 = preserveCase(w2, INTERROGATIVE_ACCENT[lower2]!);
            out.push({
              text: w2,
              start: w2Start,
              end: w2Start + w2.length,
              suggestions: [fixed2],
              reason: "interrogativeAccent",
            });
          }
        }
      }
    }

    if (sentenceStart && body[0] && body[0] === body[0]!.toLowerCase() && body[0] !== body[0]!.toUpperCase()) {
      const fixedChar = body[0]!.toUpperCase();
      const firstWord = firstWordMatch?.[1] ?? body[0]!;
      out.push({
        text: firstWord,
        start: bodyStart,
        end: bodyStart + firstWord.length,
        suggestions: [fixedChar + firstWord.slice(1)],
        reason: "lowercase",
      });
    }
  }

  // 2. Cierre `?` sin apertura `¿`
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "?" || covered.has(i) || isUrlQuestionMark(text, i)) continue;
    const rawStart = clauseStartBefore(text, i);
    const slice = text.slice(rawStart, i);
    const leadSpaces = slice.length - slice.trimStart().length;
    const start = rawStart + leadSpaces;
    const body = text.slice(start, i);
    if (!/[\p{L}]/u.test(body)) continue;
    const end = i + 1;
    const fixed = `¿${fixLeadingInterrogative(body, isSentenceStart(text, start))}?`;
    // «Juan, cómo estás?»: la pregunta suele empezar tras la última coma.
    const comma = body.lastIndexOf(",");
    const tail = comma >= 0 ? body.slice(comma + 1).trimStart() : "";
    const alt = tail ? `${body.slice(0, comma + 1)} ¿${fixLeadingInterrogative(tail, false)}?` : "";
    const [w1 = "", w2 = ""] = tail.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/[^\p{L}]+/u);
    const tailIsQuestion = w1 in INTERROGATIVE_ACCENT || (PREPOSITIONS.has(w1) && w2 in INTERROGATIVE_ACCENT);
    out.push({
      text: text.slice(start, end),
      start,
      end,
      suggestions: !alt ? [fixed] : tailIsQuestion ? [alt, fixed] : [fixed, alt],
      reason: "missingOpen",
    });
  }

  // 3. Apertura `¿` sin cierre `?`
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "¿" || covered.has(i)) continue;
    let end = i + 1;
    while (end < text.length && text[end] !== "\n" && text[end] !== "." && text[end] !== "!" && text[end] !== "¿") {
      end++;
    }
    const rawBody = text.slice(i + 1, end).trimEnd();
    if (!/[\p{L}]/u.test(rawBody)) continue;
    const bodyEnd = i + 1 + rawBody.length;
    const fixed = `¿${fixLeadingInterrogative(rawBody, isSentenceStart(text, i))}?`;
    out.push({
      text: text.slice(i, bodyEnd),
      start: i,
      end: bodyEnd,
      suggestions: [fixed],
      reason: "missingClose",
    });
  }

  return out.sort((a, b) => a.start - b.start);
}
