// T-018 (Spec 016): fusión sin duplicados entre hallazgos locales y externos (Harper / LanguageTool Cloud).
import type { Misspelling, SpellKind } from "./misspelled";

export interface ExternalFindingInput {
  text: string;
  start: number;
  end: number;
  kind?: SpellKind;
  suggestions?: string[];
  source: "local" | "cloud";
}

const MAX_SUGGESTIONS = 5;

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;

function mergeSuggestions(
  primary: readonly string[],
  secondary: readonly string[],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [...primary, ...secondary]) {
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= MAX_SUGGESTIONS) break;
  }
  return out;
}

/** Fusiona hallazgos locales y externos sin duplicar tramos; en nube prioriza las sugerencias de la nube. */
export function mergeFindings(
  local: readonly Misspelling[],
  external: readonly ExternalFindingInput[],
): Misspelling[] {
  const merged: Misspelling[] = local.map((f) => ({
    ...f,
    ...(f.suggestions ? { suggestions: [...f.suggestions] } : {}),
  }));

  for (const ext of external) {
    const idx = merged.findIndex((m) => overlaps(m, ext));
    if (idx === -1) {
      merged.push({
        text: ext.text,
        start: ext.start,
        end: ext.end,
        kind: ext.kind ?? "grammar",
        suggestions: mergeSuggestions(ext.suggestions ?? [], []),
        isError: true,
      });
      continue;
    }
    const existing = merged[idx]!;
    const existingSugs = existing.suggestions ?? [];
    const extSugs = ext.suggestions ?? [];
    existing.suggestions = ext.source === "cloud"
      ? mergeSuggestions(extSugs, existingSugs)
      : mergeSuggestions(existingSugs, extSugs);
  }

  return merged.sort((a, b) => a.start - b.start);
}
