// T-019 (Spec 016): adaptador local de Harper (Rust/WASM embebido, sin peticiones de red) para fragmentos en inglés.
import {
  isTechWord,
  overlapsProtected,
  protectedSpans,
  type ExternalGrammarFinding,
  type GrammarEngine,
  type SpellKind,
} from "@vnote/modules/spellcheck";

type HarperDialect = "en-US" | "en-GB";

const DOUBT_KINDS = new Set(["Style", "Readability", "Redundancy", "WordChoice", "Enhancement"]);

function kindForLint(lintKind: string): SpellKind {
  if (lintKind === "Spelling") return "spelling";
  if (DOUBT_KINDS.has(lintKind)) return "doubt";
  return "grammar";
}

export function createHarperGrammarEngine(): GrammarEngine {
  type LinterLike = { lint(text: string): Promise<Array<{ span(): { start: number; end: number }; lint_kind(): string; suggestions(): Array<{ get_replacement_text(): string }> }>> };
  const linters = new Map<HarperDialect, Promise<LinterLike>>();

  const getLinter = (dialectKey: HarperDialect): Promise<LinterLike> => {
    let p = linters.get(dialectKey);
    if (!p) {
      p = (async () => {
        const [{ LocalLinter, Dialect }, { binaryInlined }] = await Promise.all([
          import("harper.js"),
          import("harper.js/binaryInlined"),
        ]);
        const dialect = dialectKey === "en-GB" ? Dialect.British : Dialect.American;
        return new LocalLinter({ binary: binaryInlined, dialect });
      })();
      linters.set(dialectKey, p);
    }
    return p;
  };

  return {
    async check(req): Promise<ExternalGrammarFinding[]> {
      if (req.mode === "cloud") return [];
      if (req.lang !== "en-US" && req.lang !== "en-GB") return [];
      if (!req.text.trim()) return [];

      const linter = await getLinter(req.lang);
      const lints = await linter.lint(req.text);
      const spans = protectedSpans(req.text);
      const out: ExternalGrammarFinding[] = [];

      for (const lint of lints) {
        const { start, end } = lint.span();
        if (start < 0 || end <= start || end > req.text.length) continue;
        if (overlapsProtected(start, end, spans)) continue;
        const text = req.text.slice(start, end);
        if (!/\s/.test(text) && isTechWord(text)) continue;
        const suggestions = lint
          .suggestions()
          .map((s) => s.get_replacement_text())
          .filter((s) => s.length > 0)
          .slice(0, 5);
        out.push({
          text,
          start,
          end,
          kind: kindForLint(lint.lint_kind()),
          suggestions,
          source: "local",
        });
      }

      return out.sort((a, b) => a.start - b.start);
    },
  };
}
