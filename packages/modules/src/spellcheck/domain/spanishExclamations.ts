import { clauseStartBefore, isSentenceStart } from "./spanishQuestions";

export interface ExclamationFinding { text: string; start: number; end: number; suggestions: string[] }

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Exclamaciones en español: signo de apertura/cierre `¡…!` y mayúscula inicial. */
export function analyzeSpanishExclamations(text: string): ExclamationFinding[] {
  const out: ExclamationFinding[] = [];
  const covered = new Set<number>();

  for (const m of text.matchAll(/¡([^¡!\n]+)!/g)) {
    const start = m.index!;
    for (let k = start; k < start + m[0].length; k++) covered.add(k);
    const body = m[1]!.trimStart();
    const bodyStart = start + 1 + (m[1]!.length - body.length);
    const w = body.match(/^\p{L}+/u)?.[0];
    if (w && isSentenceStart(text, start) && w[0] !== w[0]!.toUpperCase()) {
      out.push({ text: w, start: bodyStart, end: bodyStart + w.length, suggestions: [cap(w)] });
    }
  }

  // Cierre `!` sin apertura (no `!=`, ni imagen markdown `![`).
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "!" || covered.has(i) || text[i + 1] === "=" || text[i + 1] === "[" || !/[\p{L}\p{N}\s.,]/u.test(text[i - 1] ?? "")) continue;
    const raw = clauseStartBefore(text, i);
    const lead = text.slice(raw, i).length - text.slice(raw, i).trimStart().length;
    const start = raw + lead;
    const body = text.slice(start, i);
    if (!/\p{L}/u.test(body) || body.includes("¡")) continue;
    const fix = (b: string, up: boolean) => `¡${up ? cap(b) : b}!`;
    const comma = body.lastIndexOf(",");
    const alt = comma >= 0 ? [`${body.slice(0, comma + 1)} ${fix(body.slice(comma + 1).trimStart(), false)}`] : [];
    out.push({ text: text.slice(start, i + 1), start, end: i + 1, suggestions: [fix(body, isSentenceStart(text, start)), ...alt] });
  }

  // Apertura `¡` sin cierre.
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "¡" || covered.has(i)) continue;
    let end = i + 1;
    while (end < text.length && !"\n.!?¡¿".includes(text[end]!)) end++;
    const body = text.slice(i + 1, end).trimEnd();
    if (!/\p{L}/u.test(body)) continue;
    out.push({ text: text.slice(i, i + 1 + body.length), start: i, end: i + 1 + body.length, suggestions: [`¡${body}!`] });
  }
  return out.sort((a, b) => a.start - b.start);
}
