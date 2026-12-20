// Detector único de inicio de oración (compartido por autocorrección y subrayados).
import { shouldSkip } from "./skip";

export const ABBREVIATIONS: ReadonlySet<string> = new Set([
  "p", "ej", "etc", "dr", "dra", "sr", "sra", "srta", "ing", "lic", "prof", "profra",
  "aprox", "págs", "pags", "pág", "pag", "vol", "vols", "núm", "num", "art", "cap",
  "depto", "admon", "apdo", "atte", "tel", "av", "vs", "fig", "tab", "ref", "ed",
  "trad", "coord", "al", "i", "e", "g", "mr", "mrs", "ms", "st", "inc", "ltd",
  "corp", "no", "dept", "est", "jr", "esq", "col", "edo", "cd",
]);

export const SINGLE_LETTER_STARTERS: ReadonlySet<string> = new Set(["a", "e", "o", "u", "y", "i"]);

const BLOCK_START = /^[\s¿¡"«“(]*$/u;
const AFTER_PUNCT = /([.!?…])([)"»”]*)[ \t]+([¿¡"«“(]*)$/u;
const TECH_PREFIX = /[/\\._@#$:-]$/;

export function shouldCapitalizeAt(beforeWord: string, allowBlockStart: boolean): boolean {
  if (allowBlockStart && BLOCK_START.test(beforeWord)) return true;

  const match = AFTER_PUNCT.exec(beforeWord);
  if (!match) return false;
  const punct = match[1]!;
  if (punct === "…") return false;
  if (punct !== ".") return true;

  const punctIndex = match.index;
  if (punctIndex > 0 && beforeWord[punctIndex - 1] === ".") return false;

  const prefix = beforeWord.slice(0, punctIndex);
  const chunk = /\S+$/.exec(prefix)?.[0] ?? "";
  if (!chunk || /[/:]/.test(chunk) || /\d$/.test(chunk)) return false;

  const lastWord = /([\p{L}]+)[)"»”']*$/u.exec(chunk)?.[1]?.toLowerCase() ?? "";
  if (!lastWord || lastWord.length === 1 || ABBREVIATIONS.has(lastWord)) return false;
  return true;
}

/** Devuelve la palabra capitalizada si corresponde inicio de oración; undefined si no aplica. */
export function capitalizeSentenceStart(
  word: string,
  beforeWord: string,
  allowBlockStart: boolean,
  separator: string,
): string | undefined {
  if (separator === "." || !/^\p{Ll}/u.test(word)) return undefined;
  if (word.length === 1) {
    if (!SINGLE_LETTER_STARTERS.has(word) || !/^\s$/.test(separator)) return undefined;
  } else if (shouldSkip(word)) {
    return undefined;
  }
  if (TECH_PREFIX.test(beforeWord)) return undefined;
  if (!shouldCapitalizeAt(beforeWord, allowBlockStart)) return undefined;
  return word[0]!.toUpperCase() + word.slice(1);
}
