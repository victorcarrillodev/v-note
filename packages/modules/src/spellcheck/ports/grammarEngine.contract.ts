// Suite de contrato del puerto GrammarEngine.
import { describe, it, expect } from "vitest";
import type { GrammarEngine } from "./grammarEngine";

export function grammarEngineContract(name: string, make: () => GrammarEngine | Promise<GrammarEngine>): void {
  describe(`GrammarEngine · ${name}`, () => {
    it("texto vacío devuelve lista vacía", async () => {
      const e = await make();
      expect(await e.check({ text: "", lang: "es-MX", allowCloud: true })).toEqual([]);
      expect(await e.check({ text: "   ", lang: "en-US", allowCloud: false })).toEqual([]);
    });

    it("todos los rangos coinciden con el texto original y las sugerencias no están vacías", async () => {
      const e = await make();
      const text = "This is an user with a error.";
      const res = await e.check({ text, lang: "en-US", allowCloud: false });
      for (const f of res) {
        expect(text.slice(f.start, f.end)).toBe(f.text);
        expect(f.start).toBeGreaterThanOrEqual(0);
        expect(f.end).toBeLessThanOrEqual(text.length);
        expect(f.end).toBeGreaterThan(f.start);
        for (const s of f.suggestions ?? []) expect(s.length).toBeGreaterThan(0);
      }
    });

    it("respeta allowCloud: false sin emitir hallazgos marcados como cloud", async () => {
      const e = await make();
      const res = await e.check({ text: "This is an user with a error.", lang: "en-US", allowCloud: false });
      expect(res.filter((f) => f.source === "cloud")).toEqual([]);
    });
  });
}
