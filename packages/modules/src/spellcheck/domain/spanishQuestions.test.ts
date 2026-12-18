import { describe, it, expect } from "vitest";
import { analyzeSpanishQuestions } from "./spanishQuestions";

describe("analyzeSpanishQuestions", () => {
  it("detecta falta de signo de apertura ¿ y sugiere corrección", () => {
    const res = analyzeSpanishQuestions("Como estas?");
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ text: "Como estas?", suggestions: ["¿Cómo estas?"], reason: "missingOpen" });
  });

  it("detecta falta de signo de cierre ?", () => {
    const res = analyzeSpanishQuestions("¿Qué hora es");
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ text: "¿Qué hora es", suggestions: ["¿Qué hora es?"], reason: "missingClose" });
  });

  it("detecta minúscula inicial tras ¿ al comienzo de oración", () => {
    const res = analyzeSpanishQuestions("¿tienes tiempo?");
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ text: "tienes", suggestions: ["Tienes"], reason: "lowercase" });
  });

  it("detecta interrogativos sin tilde diacrítica dentro de preguntas", () => {
    const r1 = analyzeSpanishQuestions("¿Que quieres?");
    expect(r1[0]).toMatchObject({ text: "Que", suggestions: ["Qué"], reason: "interrogativeAccent" });

    const r2 = analyzeSpanishQuestions("¿De donde vienes?");
    expect(r2[0]).toMatchObject({ text: "donde", suggestions: ["dónde"], reason: "interrogativeAccent" });

    const r3 = analyzeSpanishQuestions("¿Por que no vienes?");
    expect(r3[0]).toMatchObject({ text: "que", suggestions: ["qué"], reason: "interrogativeAccent" });
  });

  it("no marca preguntas redactadas correctamente ni URLs con ?", () => {
    expect(analyzeSpanishQuestions("¿Cómo estás? ¿Qué tal?")).toEqual([]);
    expect(analyzeSpanishQuestions("Revisa https://example.com?page=1")).toEqual([]);
  });
});

describe("preguntas: casos añadidos", () => {
  it("acentúa el interrogativo tras conjunción", () => {
    expect(analyzeSpanishQuestions("¿Y como lo hiciste?")[0]).toMatchObject({ text: "como", suggestions: ["cómo"] });
  });
  it("tras «:» no exige mayúscula", () => {
    expect(analyzeSpanishQuestions("Pregunta: ¿cómo estás?")).toEqual([]);
  });
  it("sin apertura, ofrece abrir tras la coma", () => {
    const [f] = analyzeSpanishQuestions("Juan, cómo estás?");
    expect(f!.suggestions[0]).toBe("Juan, ¿cómo estás?");
  });
});
