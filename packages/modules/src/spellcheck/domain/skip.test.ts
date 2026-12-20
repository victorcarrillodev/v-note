// T-2 (S9) + T-009 (Spec 016): qué se omite automáticamente para no marcar falsos positivos.
import { describe, it, expect } from "vitest";
import { shouldSkip, checkableWords, protectedSpans, overlapsProtected } from "./skip";

describe("shouldSkip (por palabra)", () => {
  it.each(["CamelCase", "miVariable", "iPhone", "snake_case", "v2", "abc123", "API", "HTTP", "NASA", "SQLITE", "DOCKER", "GITHUB", "a"])(
    "omite %s", (w) => expect(shouldSkip(w)).toBe(true));
  it.each(["casa", "Casa", "canción", "hello", "Hello"])(
    "no omite %s", (w) => expect(shouldSkip(w)).toBe(false));
  it("no omite palabras largas en mayúsculas (más de 6 letras)", () => {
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
  it("omite rutas Unix/Windows, extensiones, nombres de archivo, flags, versiones, IPs y hex", () => {
    expect(w("edita /etc/hosts y C:\\Users\\app\\config.json usando .tsx y index.ts")).toEqual(["edita", "usando"]);
    expect(w("pasa --force o -rf en v2.1.0 hacia 127.0.0.1:8080 y 0xFF00 #1a2b3c casa")).toEqual(["pasa", "en", "hacia", "casa"]);
  });
  it("omite comandos CLI sin backticks tras prompt o con subcomando/flag", () => {
    expect(w("$ docker compose up -d")).toEqual([]);
    expect(w("Ejecuta git push -f origin/main y revisa la cassa")).toEqual(["Ejecuta", "revisa", "la", "cassa"]);
    expect(w("Corre npm install --save-dev luego prueba")).toEqual(["Corre", "luego", "prueba"]);
  });
  it("no rompe cierres de oración sin espacio como «fin.Luego»", () => {
    const spans = protectedSpans("fin.Luego sigue");
    expect(overlapsProtected(0, 9, spans)).toBe(false);
    expect(w("fin.Luego sigue")).toEqual(["fin", "Luego", "sigue"]);
  });
});
