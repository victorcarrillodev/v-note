// T-074 (spec 015, RF-25): resumir, tarjetas y explicar código con prompts puros y un proveedor falso.
import { describe, expect, it } from "vitest";
import { appError, err, ok, type Result } from "@vnote/shared";
import type { AiProvider } from "../ports/AiProvider";
import { cards, cardsPrompt, explainCode, explainCodePrompt, parseCards, summarize, summaryPrompt } from "./assistant";

function fake(reply: Result<string>): AiProvider & { prompts: string[] } {
  const prompts: string[] = [];
  return { prompts, async complete(p) { prompts.push(p); return reply; } };
}

describe("prompts", () => {
  it("incluyen el texto y piden el idioma de la interfaz", () => {
    expect(summaryPrompt("TCP es fiable", "es")).toContain("Resume en español");
    expect(summaryPrompt("TCP es fiable", "es")).toContain("TCP es fiable");
    expect(summaryPrompt("x", "en")).toContain("in English");
    expect(cardsPrompt("x", "es")).toContain("pregunta :: respuesta");
    expect(explainCodePrompt("print(1)", "python", "es")).toContain("```python\nprint(1)\n```");
  });

  it("recortan textos enormes", () => {
    expect(summaryPrompt("a".repeat(50_000), "es").length).toBeLessThan(13_000);
  });
});

describe("parseCards", () => {
  it("lee «pregunta :: respuesta» y tolera viñetas y numeración", () => {
    expect(parseCards("- ¿TCP? :: Fiable\n2. ¿UDP? :: No fiable\nruido sin formato\n:: sin pregunta")).toEqual([
      { front: "¿TCP?", back: "Fiable" },
      { front: "¿UDP?", back: "No fiable" },
    ]);
  });
});

describe("casos de uso", () => {
  it("summarize devuelve la respuesta sin espacios sobrantes", async () => {
    const ai = fake(ok("  • Punto 1\n"));
    expect(await summarize(ai, "apuntes", "es")).toEqual(ok("• Punto 1"));
    expect(ai.prompts[0]).toContain("apuntes");
  });

  it("cards convierte la respuesta en tarjetas", async () => {
    const r = await cards(fake(ok("¿Qué es RAM? :: Memoria volátil")), "apuntes", "es");
    expect(r).toEqual(ok([{ front: "¿Qué es RAM?", back: "Memoria volátil" }]));
  });

  it("explainCode manda el código y el lenguaje", async () => {
    const ai = fake(ok("Imprime 1"));
    expect(await explainCode(ai, "print(1)", "python", "en")).toEqual(ok("Imprime 1"));
    expect(ai.prompts[0]).toContain("python");
  });

  it("sin texto no llama al proveedor", async () => {
    const ai = fake(ok("x"));
    const r = await summarize(ai, "   ", "es");
    expect(r.ok).toBe(false);
    expect(ai.prompts).toHaveLength(0);
    expect((await cards(ai, "", "es")).ok).toBe(false);
    expect((await explainCode(ai, "", "js", "es")).ok).toBe(false);
  });

  it("propaga el error del proveedor", async () => {
    const r = await summarize(fake(err(appError("INVALID", "caído", { reason: "unreachable" }))), "x", "es");
    expect(r.ok).toBe(false);
  });
});
