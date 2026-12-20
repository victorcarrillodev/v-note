import { describe, expect, it } from "vitest";
import { mermaidBlockText, readMermaidMeta, writeMermaidMeta } from "./mermaidDirective";

describe("directiva %% vnote (spec 017, T-020/T-021)", () => {
  it("escribe, lee y quita los metadatos sin tocar el código", () => {
    const code = writeMermaidMeta("graph TD\n A-->B", { title: "Flujo", look: "sketch" });
    expect(code).toBe('%% vnote: {"title":"Flujo","look":"sketch"}\ngraph TD\n A-->B');
    expect(readMermaidMeta(code)).toEqual({ meta: { title: "Flujo", look: "sketch" }, body: "graph TD\n A-->B" });
    expect(writeMermaidMeta(code, { title: undefined, look: "clean" })).toBe("graph TD\n A-->B");
  });

  it("ignora una directiva dañada o con valores inválidos", () => {
    expect(readMermaidMeta("%% vnote: {mal\ngraph TD").meta).toBeUndefined();
    expect(readMermaidMeta('%% vnote: {"look":"neón"}\ngraph TD')).toEqual({ meta: undefined, body: "graph TD" });
  });

  it("el texto indexable trae título, pie y código, sin la directiva", () => {
    const t = mermaidBlockText('%% vnote: {"title":"Red","caption":"Figura 2"}\ngraph TD\n A-->B');
    expect(t).toBe("Red\nFigura 2\ngraph TD\n A-->B");
  });
});
