import { describe, it, expect } from "vitest";
import { analyzeSpanishExclamations as run } from "./spanishExclamations";

describe("analyzeSpanishExclamations", () => {
  it("bien formada no marca nada", () => { expect(run("Dijo: ¡qué bien! y se fue")).toEqual([]); });
  it("falta apertura", () => { expect(run("Qué bien!")[0]!.suggestions[0]).toBe("¡Qué bien!"); });
  it("falta cierre", () => { expect(run("¡Qué bien")[0]!.suggestions[0]).toBe("¡Qué bien!"); });
  it("mayúscula al inicio de oración", () => { expect(run("¡hola!")[0]).toMatchObject({ text: "hola", suggestions: ["Hola"] }); });
  it("ignora != y markdown de imagen", () => { expect(run("a != b ![x](y)")).toEqual([]); });
});
