// T-14 (S8): en bloques de código solo se revisan comentarios y strings.
import { describe, it, expect } from "vitest";
import { maskCode } from "./maskCode";

describe("maskCode", () => {
  const text = 'let fooBar = "hola mundo"; // comentario';
  const tokens = [
    { from: 0, to: 3, cls: "tok-keyword" },
    { from: 13, to: 26, cls: "tok-string" },
    { from: 28, to: 40, cls: "tok-comment" },
  ];
  it("conserva comentarios y strings y borra el resto con espacios", () => {
    const m = maskCode(text, tokens);
    expect(m.length).toBe(text.length);
    expect(m.slice(13, 26)).toBe(text.slice(13, 26));
    expect(m.slice(28, 40)).toBe(text.slice(28, 40));
    expect(m.slice(0, 13).trim()).toBe("");
  });
  it("conserva los saltos de línea para no mover posiciones", () => {
    const t = "a\n// nota\nb";
    const m = maskCode(t, [{ from: 2, to: 9, cls: "tok-comment" }]);
    expect(m).toBe(" \n// nota\n ");
  });
  it("sin tokens de texto natural no queda nada que revisar", () => {
    expect(maskCode("x = 1", [{ from: 0, to: 1, cls: "tok-variable" }]).trim()).toBe("");
  });
});
