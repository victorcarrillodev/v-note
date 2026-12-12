// T-2 (S9): qué se omite automáticamente para no marcar falsos positivos.
import { describe, it, expect } from "vitest";
import { shouldSkip, checkableWords } from "./skip";

describe("shouldSkip (por palabra)", () => {
  it.each(["CamelCase", "miVariable", "iPhone", "snake_case", "v2", "abc123", "API", "HTTP", "NASA", "a"])(
    "omite %s", (w) => expect(shouldSkip(w)).toBe(true));
  it.each(["casa", "Casa", "canción", "hello", "Hello"])(
    "no omite %s", (w) => expect(shouldSkip(w)).toBe(false));
  it("no omite siglas largas en mayúsculas (más de 5 letras)", () => {
    expect(shouldSkip("HOLAMUNDO")).toBe(false);
  });
});

describe("checkableWords (por texto)", () => {
  const w = (t: string) => checkableWords(t).map((x) => x.text);
  it("omite URLs, emails y @menciones completos", () => {
    expect(w("mira https://ejemplo.com/pagina?x=1 y www.ejemplo.org o ana@correo.com con @victor casa"))
      .toEqual(["mira", "con", "casa"]); // «y» y «o» se omiten: una letra
  });
  it("omite código inline entre acentos graves", () => {
    expect(w("usa `const fooBar = 1` ahora")).toEqual(["usa", "ahora"]);
  });
  it("mantiene posiciones sobre el texto original", () => {
    const text = "ver https://x.io casa";
    const [, casa] = checkableWords(text);
    expect(text.slice(casa!.start, casa!.end)).toBe("casa");
  });
  it("aplica las reglas por palabra", () => {
    expect(w("hola miVariable mundo API")).toEqual(["hola", "mundo"]);
  });
});
