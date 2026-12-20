import { describe, it, expect } from "vitest";
import { isSpanglishTechVerb, isTechWord, suggestTechWords } from "./techVocabulary";

describe("techVocabulary", () => {
  it("reconoce términos técnicos de programación, redes, SO, BD, cloud y matemáticas", () => {
    for (const term of [
      "kubernetes", "postgresql", "middleware", "deployment", "dockerfile",
      "monorepo", "websocket", "oauth", "eigenvalue", "backpropagation", "tauri",
    ]) {
      expect(isTechWord(term), term).toBe(true);
    }
  });

  it("reconoce verbos de Spanglish técnico conjugados y con enclíticos", () => {
    for (const verb of [
      "debuggear", "debuggeamos", "debuggeándose", "pushear", "pusheé", "pushearon",
      "pusheándolo", "commitear", "commiteado", "commiteados", "loguearse", "logueándome",
      "deployar", "deployaron", "deployeado", "hashear", "hasheando", "cacheado",
      "mockear", "parseando", "refactorizar", "refactorizamos", "refactorizándolo", "dockerizar",
    ]) {
      expect(isSpanglishTechVerb(verb), verb).toBe(true);
      expect(isTechWord(verb), verb).toBe(true);
    }
  });

  it("rechaza typos y palabras comodín de pruebas", () => {
    for (const bad of ["debuggeamso", "pushearr", "commiteadoo", "foo", "bar", "baz", "asdf", "zeta", "cassa", "wrold", "holaa"]) {
      expect(isTechWord(bad), bad).toBe(false);
    }
  });

  it("propone candidatos técnicos cercanos para typos como deploiment, kubernets y postgressql", () => {
    expect(suggestTechWords("deploiment")).toContain("deployment");
    expect(suggestTechWords("kubernets")).toContain("kubernetes");
    expect(suggestTechWords("postgressql")).toContain("postgresql");
  });
});
