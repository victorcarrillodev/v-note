// Contrato del puerto SpellEngine: lo corren los adaptadores contra diccionarios reales (es-MX y en-US).
import { describe, it, expect } from "vitest";
import type { SpellEngine } from "./spellEngine";

export function spellEngineContract(name: string, make: () => SpellEngine | Promise<SpellEngine>): void {
  describe(`SpellEngine · ${name}`, () => {
    it("un idioma sin cargar no opina: todo es correcto y no sugiere", async () => {
      const e = await make();
      expect(await e.check("es-MX", ["cassa", "zzzz"])).toEqual([true, true]);
      expect(await e.suggest("es-MX", "cassa")).toEqual([]);
    });
    it("es-MX: reconoce palabras con tilde y mayúscula inicial, rechaza errores", async () => {
      const e = await make(); await e.load("es-MX");
      expect(await e.check("es-MX", ["casa", "Casa", "canción", "cassa", "asdfgh"])).toEqual([true, true, true, false, false]);
    });
    it("en-US: reconoce inglés y rechaza errores", async () => {
      const e = await make(); await e.load("en-US");
      expect(await e.check("en-US", ["house", "don't", "hosue"])).toEqual([true, true, false]);
    });
    it("los idiomas son independientes", async () => {
      const e = await make(); await e.load("es-MX"); await e.load("en-US");
      expect(await e.check("es-MX", ["house"])).toEqual([false]);
      expect(await e.check("en-US", ["casa"])).toEqual([false]);
    });
    it("sugiere correcciones", async () => {
      const e = await make(); await e.load("es-MX"); await e.load("en-US");
      expect(await e.suggest("es-MX", "cassa")).toContain("casa");
      expect(await e.suggest("en-US", "hosue")).toContain("house");
    });
    it("cargar dos veces el mismo idioma es inocuo", async () => {
      const e = await make(); await e.load("en-US"); await e.load("en-US");
      expect(await e.check("en-US", ["house"])).toEqual([true]);
    });
  });
}
