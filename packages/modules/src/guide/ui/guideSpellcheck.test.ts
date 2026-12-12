// T-24 (S12): la guía de bienvenida explica el corrector ortográfico y el diccionario personal.
import { describe, it, expect } from "vitest";
import { buildGuidePlan } from "./guidePlan";

describe("guía: corrector ortográfico", () => {
  it.each([["es", "Corrector ortográfico", "diccionario personal"], ["en", "Spellcheck", "personal dictionary"]] as const)("%s: tiene su sección", (lang, heading, word) => {
    const editor = buildGuidePlan(lang).root.children[3]!;
    const heads = editor.blocks.filter((b) => b.type === "heading").map((b) => JSON.stringify(b.content));
    expect(heads.some((h) => h.includes(heading))).toBe(true);
    expect(JSON.stringify(editor.blocks).toLowerCase()).toContain(word);
  });
});
