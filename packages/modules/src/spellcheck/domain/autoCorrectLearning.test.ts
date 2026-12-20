import { describe, it, expect } from "vitest";
import {
  createAutoCorrectLearning,
  parseAutoCorrectSkip,
  REVERT_SUPPRESS_THRESHOLD,
  serializeAutoCorrectSkip,
} from "./autoCorrectLearning";

describe("autoCorrectLearning", () => {
  it("serializa y parsea de forma determinista y tolera entradas inválidas", () => {
    expect(parseAutoCorrectSkip(null)).toEqual([]);
    expect(parseAutoCorrectSkip("{mal")).toEqual([]);
    expect(parseAutoCorrectSkip('["Tambien","aqui","tambien",42,""]')).toEqual(["aqui", "tambien"]);
    expect(serializeAutoCorrectSkip(["Tambien", "aqui", "tambien"])).toBe('["aqui","tambien"]');
  });

  it("suprime una palabra tras 2 reversiones", () => {
    expect(REVERT_SUPPRESS_THRESHOLD).toBe(2);
    const learner = createAutoCorrectLearning();
    expect(learner.isSuppressed("tambien")).toBe(false);
    expect(learner.recordRevert("Tambien")).toEqual({ count: 1, suppressedNow: false, list: [] });
    expect(learner.isSuppressed("tambien")).toBe(false);
    expect(learner.recordRevert("tambien")).toEqual({ count: 2, suppressedNow: true, list: ["tambien"] });
    expect(learner.isSuppressed("TAMBIEN")).toBe(true);
    expect(learner.recordRevert("tambien")).toEqual({ count: 3, suppressedNow: false, list: ["tambien"] });
  });

  it("carga lista inicial y permite reemplazarla (sync remoto)", () => {
    const learner = createAutoCorrectLearning(["Aqui"]);
    expect(learner.isSuppressed("aqui")).toBe(true);
    learner.replaceAll(["despues", "DESPUES"]);
    expect(learner.isSuppressed("aqui")).toBe(false);
    expect(learner.list()).toEqual(["despues"]);
  });
});
