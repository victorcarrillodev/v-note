// T-076: la guía de bienvenida explica las gráficas e incluye una de ejemplo válida.
import { describe, it, expect } from "vitest";
import { parseSpec } from "@vnote/modules/charts";
import { buildGuidePlan } from "./guidePlan";

describe("guía: gráficas", () => {
  it.each([["es", "Gráficas", "27 tipos"], ["en", "Charts", "27 types"]] as const)("%s: tiene su sección y una gráfica de ejemplo", (lang, heading, word) => {
    const blocks = buildGuidePlan(lang).root.children.flatMap((p) => p.blocks);
    expect(blocks.some((b) => b.type === "heading" && JSON.stringify(b.content).includes(heading))).toBe(true);
    expect(JSON.stringify(blocks)).toContain(word);
    const chart = blocks.find((b) => b.type === "chart")!;
    expect(parseSpec(String(chart.props.data)).kind).toBe("ok");
  });
});
