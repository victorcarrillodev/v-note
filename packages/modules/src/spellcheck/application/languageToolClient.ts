// T-020 (Spec 016): cliente opcional de LanguageTool en la nube (apagado por defecto, degradación silenciosa).
import { isTechWord } from "../domain/techVocabulary";
import { overlapsProtected, protectedSpans } from "../domain/skip";
import { isEnglishLang, isSpanishLang } from "../domain/spellSettings";
import type { ExternalGrammarFinding, GrammarEngine } from "../ports/grammarEngine";
import type { SpellKind } from "../domain/misspelled";

export const LANGUAGETOOL_API_HOST = "api.languagetool.org";
export const LANGUAGETOOL_ENDPOINT = `https://${LANGUAGETOOL_API_HOST}/v2/check`;

export type LanguageToolFetch = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{
  status: number;
  json(): Promise<unknown>;
}>;

export interface LanguageToolOptions {
  fetch: LanguageToolFetch;
  isEnabled: () => boolean;
  now?: () => number;
  maxRequestsPerMinute?: number;
}

interface LtMatch {
  offset?: unknown;
  length?: unknown;
  replacements?: unknown;
  rule?: { issueType?: unknown };
}

const MAX_CACHE = 200;
const WINDOW_MS = 60_000;
const COOLDOWN_429_MS = 60_000;
const MAX_SUGGESTIONS = 5;

function mapIssueKind(issueType: unknown): SpellKind {
  if (issueType === "misspelling") return "spelling";
  if (issueType === "style") return "doubt";
  return "grammar";
}

function parseMatches(text: string, payload: unknown): ExternalGrammarFinding[] {
  if (!payload || typeof payload !== "object") return [];
  const rawMatches = (payload as { matches?: unknown }).matches;
  if (!Array.isArray(rawMatches)) return [];

  const spans = protectedSpans(text);
  const out: ExternalGrammarFinding[] = [];

  for (const raw of rawMatches) {
    if (!raw || typeof raw !== "object") continue;
    const m = raw as LtMatch;
    if (typeof m.offset !== "number" || typeof m.length !== "number") continue;
    const start = Math.floor(m.offset);
    const end = start + Math.floor(m.length);
    if (start < 0 || end <= start || end > text.length) continue;
    if (overlapsProtected(start, end, spans)) continue;
    const slice = text.slice(start, end);
    if (!/\s/.test(slice) && isTechWord(slice)) continue;

    const replacements = Array.isArray(m.replacements) ? m.replacements : [];
    const suggestions: string[] = [];
    for (const r of replacements) {
      if (!r || typeof r !== "object") continue;
      const val = (r as { value?: unknown }).value;
      if (typeof val === "string" && val.length > 0 && !suggestions.includes(val)) {
        suggestions.push(val);
        if (suggestions.length >= MAX_SUGGESTIONS) break;
      }
    }

    out.push({
      text: slice,
      start,
      end,
      kind: mapIssueKind(m.rule?.issueType),
      suggestions,
      source: "cloud",
    });
  }

  return out.sort((a, b) => a.start - b.start);
}

/** Motor gramatical remoto opcional hacia LanguageTool Cloud con caché, límite de frecuencia y degradación silenciosa. */
export function createLanguageToolEngine({
  fetch,
  isEnabled,
  now = () => Date.now(),
  maxRequestsPerMinute = 18,
}: LanguageToolOptions): GrammarEngine {
  const cache = new Map<string, ExternalGrammarFinding[]>();
  const timestamps: number[] = [];
  let cooldownUntil = 0;

  const remember = (key: string, value: ExternalGrammarFinding[]) => {
    if (cache.size >= MAX_CACHE) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, value);
  };

  return {
    async check(req): Promise<ExternalGrammarFinding[]> {
      if (req.mode === "local" || !req.allowCloud || !isEnabled() || !req.text.trim()) return [];

      const cacheKey = `${req.lang}\0${req.text}`;
      const hit = cache.get(cacheKey);
      if (hit) return hit;

      const t = now();
      if (t < cooldownUntil) return [];
      while (timestamps.length > 0 && t - timestamps[0]! >= WINDOW_MS) timestamps.shift();
      if (timestamps.length >= maxRequestsPerMinute) return [];
      timestamps.push(t);

      const esVariant = isSpanishLang(req.lang) ? req.lang : "es-MX";
      const enVariant = isEnglishLang(req.lang) ? req.lang : "en-US";
      const body = new URLSearchParams({
        text: req.text,
        language: "auto",
        preferredVariants: `${esVariant},${enVariant}`,
      }).toString();

      try {
        const res = await fetch(LANGUAGETOOL_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body,
        });
        if (res.status === 429) {
          cooldownUntil = t + COOLDOWN_429_MS;
          return [];
        }
        if (res.status < 200 || res.status >= 300) return [];
        const parsed = parseMatches(req.text, await res.json());
        remember(cacheKey, parsed);
        return parsed;
      } catch {
        return [];
      }
    },
  };
}
