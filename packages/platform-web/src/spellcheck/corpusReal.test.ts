// @vitest-environment node
// T-017 (Spec 016): evaluación del corpus completo contra los diccionarios Hunspell reales es-MX y en-US.
import { describe, it, expect } from "vitest";
import { CLEAN_CORPUS, ERROR_CORPUS, evaluateCorpus } from "@vnote/modules/spellcheck";
import { createNspellEngine } from "./nspellEngine";
import { nodeDictionaryLoader } from "./testSupport/nodeLoader";

describe("corpus real (nspell es-MX + en-US)", () => {
  it("cumple la línea base: 0 falsos positivos y >= 96 % de aciertos", async () => {
    const engine = createNspellEngine(nodeDictionaryLoader);
    await engine.load("es-MX");
    await engine.load("en-US");

    const metrics = await evaluateCorpus(engine, CLEAN_CORPUS, ERROR_CORPUS, ["es-MX", "en-US"]);
    expect(metrics.falsePositiveDetails).toEqual([]);
    expect(metrics.recall).toBeGreaterThanOrEqual(0.96);
    expect(metrics.badSuggestions).toEqual([]);
  }, 30_000);
});
