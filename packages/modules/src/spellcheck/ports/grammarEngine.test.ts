import { describe, it, expect } from "vitest";
import { grammarEngineContract } from "./grammarEngine.contract";
import { createCompositeGrammarEngine, noopGrammarEngine, type GrammarEngine } from "./grammarEngine";

grammarEngineContract("noop", () => noopGrammarEngine);

const fakeGrammarEngine: GrammarEngine = {
  async check({ text, allowCloud }) {
    if (!text.trim()) return [];
    const findings: Awaited<ReturnType<GrammarEngine["check"]>> = [];
    const m = /an user/.exec(text);
    if (m) {
      findings.push({
        text: m[0],
        start: m.index,
        end: m.index + m[0].length,
        kind: "grammar",
        suggestions: ["a user"],
        source: "local",
      });
    }
    if (allowCloud) {
      const m2 = /a error/.exec(text);
      if (m2) {
        findings.push({
          text: m2[0],
          start: m2.index,
          end: m2.index + m2[0].length,
          kind: "grammar",
          suggestions: ["an error"],
          source: "cloud",
        });
      }
    }
    return findings;
  },
};

grammarEngineContract("fake", () => fakeGrammarEngine);

const failingEngine: GrammarEngine = {
  async check() {
    throw new Error("boom");
  },
};

grammarEngineContract("composite", () => createCompositeGrammarEngine(fakeGrammarEngine, failingEngine));

describe("createCompositeGrammarEngine", () => {
  it("combina hallazgos de varios motores e ignora los que fallan", async () => {
    const engine = createCompositeGrammarEngine(fakeGrammarEngine, failingEngine);
    const res = await engine.check({ text: "This is an user with a error.", lang: "en-US", allowCloud: true });
    expect(res.map((r) => r.text)).toEqual(["an user", "a error"]);
  });
});
