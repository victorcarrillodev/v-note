// @vitest-environment node
// T-019 (Spec 016): contrato y comportamiento real de Harper WASM en inglés.
import { describe, it, expect } from "vitest";
import { grammarEngineContract } from "@vnote/modules/spellcheck/contract/grammarEngine";
import { createHarperGrammarEngine } from "./harperEngine";

const sharedEngine = createHarperGrammarEngine();
grammarEngineContract("harper", () => sharedEngine);

describe("harperEngine", () => {
  it("detecta errores gramaticales reales en inglés", async () => {
    const res = await sharedEngine.check({ text: "This is an example of a error. We should of known.", lang: "en-US", mode: "local" });
    expect(res.length).toBeGreaterThanOrEqual(1);
    expect(res.every((f) => f.source === "local")).toBe(true);
    expect(res.some((f) => f.text.toLowerCase().includes("a error") || f.text.toLowerCase().includes("should of") || f.text === "a")).toBe(true);
  }, 30_000);

  it("no se ejecuta para español ni en modo cloud", async () => {
    expect(await sharedEngine.check({ text: "This is a error.", lang: "es-MX", mode: "local" })).toEqual([]);
    expect(await sharedEngine.check({ text: "This is a error.", lang: "en-US", mode: "cloud", allowCloud: true })).toEqual([]);
  });

  it("no marca falsos positivos en términos técnicos ni rutas protegidas", async () => {
    const res = await sharedEngine.check({
      text: "Kubernetes and PostgreSQL run cleanly. Edit /etc/hosts carefully.",
      lang: "en-US",
      mode: "local",
    });
    const flagged = res.map((f) => f.text.toLowerCase());
    expect(flagged).not.toContain("kubernetes");
    expect(flagged).not.toContain("postgresql");
    expect(flagged).not.toContain("/etc/hosts");
  }, 30_000);
});
