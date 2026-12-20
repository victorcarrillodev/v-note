// T-011 (Spec 016): detección automática de idioma (es/en) por oración o fragmento.
import { protectedSpans, overlapsProtected } from "./skip";
import { ABBREVIATIONS } from "./sentenceStart";
import { isTechWord } from "./techVocabulary";
import { tokenize } from "./tokenize";

export type FragmentLang = "es" | "en";

export interface TextFragment {
  start: number;
  end: number;
  text: string;
  lang: FragmentLang;
}

const ES_STOPWORDS = new Set([
  "hola", "mundo", "casa",
  "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "en", "con", "por",
  "para", "sin", "sobre", "entre", "hacia", "desde", "hasta", "según", "que", "qué", "como",
  "cómo", "cuando", "cuándo", "donde", "dónde", "porque", "aunque", "pero", "sino", "muy", "tan",
  "ya", "si", "sí", "es", "son", "fue", "era", "ser", "estar", "está", "están", "hay", "tiene",
  "tienen", "hace", "hacen", "puede", "pueden", "debe", "deben", "este", "esta", "estos", "estas",
  "esto", "eso", "todo", "toda", "todos", "todas", "cada", "otro", "otra", "otros", "otras",
  "su", "sus", "mi", "mis", "tu", "tus", "se", "le", "les", "lo", "me", "te", "nos", "y", "o",
  "ni", "no", "más", "también", "además", "después", "antes", "ahora", "aquí", "ahí", "hice",
  "hizo", "vamos", "voy", "creo", "pienso", "tengo", "tenemos", "usando", "usar", "usa", "ver",
  "revisa", "revisar", "agrega", "agregar", "guardar", "guarda", "cambia", "cambiar",
]);

const EN_STOPWORDS = new Set([
  "the", "and", "that", "this", "these", "those", "with", "from", "into", "about", "before",
  "after", "under", "over", "between", "through", "during", "here", "there", "when", "where",
  "why", "how", "all", "any", "both", "each", "some", "such", "only", "than", "too", "very",
  "can", "will", "just", "should", "would", "could", "might", "must", "not", "but", "for",
  "are", "was", "were", "been", "being", "have", "has", "had", "does", "did", "is", "am", "be",
  "if", "or", "as", "at", "by", "of", "to", "in", "on", "it", "its", "he", "his", "she", "her",
  "they", "them", "their", "we", "our", "you", "your", "who", "which", "what", "because",
  "while", "although", "unless", "until", "return", "returns", "check", "checks", "always",
  "never", "sometimes", "often", "then", "also", "still", "already", "make", "makes", "take",
  "takes", "give", "gives", "use", "uses", "used", "need", "needs", "want", "wants", "know",
  "think", "work", "works", "working", "running", "server", "user", "users", "file", "files",
  "value", "values", "function", "invalid", "valid", "empty", "missing", "found", "error",
  "errors", "please", "thank", "thanks", "new", "old", "big",
  "small", "good", "bad", "great", "first", "last", "next", "same", "other", "more", "most",
]);

const EN_CONTRACTIONS =
  /\b(?:don't|doesn't|didn't|isn't|aren't|wasn't|weren't|won't|can't|couldn't|shouldn't|wouldn't|haven't|hasn't|hadn't|it's|that's|what's|there's|here's|let's|i'm|i've|i'll|i'd|you're|you've|we're|we've|they're|they've)\b/gi;

const ES_CHARS = /[áéíóúüñ¿¡]/gi;
const ES_SUFFIX = /(?:ción|sión|mente|miento|dad|ando|iendo)$/u;
const EN_ABBREVS = new Set(["e.g", "i.e", "mr", "mrs", "ms", "dr", "st", "vs", "etc"]);

function isSentenceBoundaryDot(text: string, idx: number): boolean {
  const ch = text[idx];
  if (ch !== ".") return true;
  if (idx > 0 && text[idx - 1] === ".") return false;
  if (idx + 1 < text.length && text[idx + 1] === ".") return false;
  const before = text.slice(Math.max(0, idx - 16), idx);
  const word = /[\p{L}.]+$/u.exec(before)?.[0]?.toLowerCase() ?? "";
  if (!word) return false;
  if (word.length === 1 || ABBREVIATIONS.has(word) || EN_ABBREVS.has(word)) return false;
  return true;
}

function splitRanges(text: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "\n") {
      if (i > start && text.slice(start, i).trim()) ranges.push({ start, end: i });
      while (i + 1 < text.length && text[i + 1] === "\n") i++;
      start = i + 1;
      continue;
    }
    if ((ch === "." || ch === "!" || ch === "?" || ch === "…") && isSentenceBoundaryDot(text, i)) {
      let end = i + 1;
      while (end < text.length && (text[end] === "." || text[end] === "!" || text[end] === "?" || text[end] === "…")) end++;
      const next = text[end];
      if (end === text.length || /\s/.test(next!)) {
        if (text.slice(start, end).trim()) ranges.push({ start, end });
        while (end < text.length && (text[end] === " " || text[end] === "\t")) end++;
        start = end;
        i = end - 1;
      }
    }
  }

  if (start < text.length && text.slice(start).trim()) {
    ranges.push({ start, end: text.length });
  }
  return ranges;
}

function scoreLanguage(segment: string, defaultLang: FragmentLang): FragmentLang {
  const spans = protectedSpans(segment);
  let esScore = 0;
  let enScore = 0;

  const esChars = segment.match(ES_CHARS);
  if (esChars) esScore += esChars.length * 1.5;

  for (const m of segment.matchAll(EN_CONTRACTIONS)) {
    if (!overlapsProtected(m.index!, m.index! + m[0].length, spans)) enScore += 2.5;
  }

  for (const t of tokenize(segment)) {
    if (overlapsProtected(t.start, t.end, spans)) continue;
    const lower = t.text.toLowerCase();
    // Los términos técnicos/Spanglish no inclinan una oración española hacia inglés.
    if (isTechWord(lower)) continue;
    if (ES_STOPWORDS.has(lower)) esScore += 1.5;
    else if (lower.length >= 5 && ES_SUFFIX.test(lower)) esScore += 1;
    if (EN_STOPWORDS.has(lower)) enScore += 1.5;
  }

  if (defaultLang === "es") return enScore - esScore >= 1.5 ? "en" : "es";
  return esScore - enScore >= 1.5 ? "es" : "en";
}

/** Clasifica cada oración o línea del texto como español o inglés preservando rangos exactos. */
export function detectFragments(text: string, defaultLang: FragmentLang = "es"): TextFragment[] {
  if (!text.trim()) return [];
  const ranges = splitRanges(text);
  return ranges.map((r) => {
    const seg = text.slice(r.start, r.end);
    return {
      start: r.start,
      end: r.end,
      text: seg,
      lang: scoreLanguage(seg, defaultLang),
    };
  });
}
