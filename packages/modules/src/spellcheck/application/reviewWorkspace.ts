import type { Misspelling, SpellKind } from "./checkText";
import type { PageSpellInfo } from "./spellSession";

/** Texto de una página con lo que el corrector necesita saber de ella (idiomas, palabras propias…). */
export interface PageText extends PageSpellInfo { title: string; text: string }
export interface PageReview { pageId: string; title: string; total: number; byKind: Partial<Record<SpellKind, number>> }

/** Revisa varias páginas (una línea = un bloque, como en el editor) y devuelve solo las que tienen errores, de más a menos. */
export async function reviewPages(pages: readonly PageText[], analyze: (text: string, page: PageText) => Promise<Misspelling[]>): Promise<PageReview[]> {
  const out: PageReview[] = [];
  for (const p of pages) {
    const byKind: PageReview["byKind"] = {};
    let total = 0;
    for (const line of [p.title, ...p.text.split(/\r?\n/)]) {
      if (!line.trim()) continue;
      for (const f of await analyze(line, p)) {
        if (f.isError === false) continue;
        const k = f.kind ?? "spelling";
        byKind[k] = (byKind[k] ?? 0) + 1;
        total++;
      }
    }
    if (total > 0) out.push({ pageId: p.pageId, title: p.title, total, byKind });
  }
  return out.sort((a, b) => b.total - a.total);
}
