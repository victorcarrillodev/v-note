// T-3 (S2): una palabra es error solo si ningún idioma activo la conoce.
import { describe, it, expect } from "vitest";
import { isMisspelled } from "./misspelled";
import type { Language } from "./languages";

const known: Record<string, string[]> = { "es-MX": ["casa", "perro"], "en-US": ["house", "dog"] };
const check = (lang: Language, word: string) => (known[lang] ?? []).includes(word.toLowerCase());

describe("isMisspelled", () => {
  it("un solo idioma: conocida = correcta, desconocida = error", () => {
    expect(isMisspelled("casa", ["es-MX"], check)).toBe(false);
    expect(isMisspelled("house", ["es-MX"], check)).toBe(true);
  });
  it("ambos idiomas: es válida si está en alguno", () => {
    const both: Language[] = ["es-MX", "en-US"];
    expect(isMisspelled("casa", both, check)).toBe(false);
    expect(isMisspelled("house", both, check)).toBe(false);
    expect(isMisspelled("asdfgh", both, check)).toBe(true);
  });
  it("sin idiomas activos nada es error", () => {
    expect(isMisspelled("asdfgh", [], check)).toBe(false);
  });
  it("no consulta más idiomas una vez que uno acepta la palabra", () => {
    const calls: string[] = [];
    isMisspelled("casa", ["es-MX", "en-US"], (l, w) => { calls.push(l); return check(l, w); });
    expect(calls).toEqual(["es-MX"]);
  });
});
