import { describe, it, expect } from "vitest";
import { analyzeSpanishGrammar as run } from "./spanishGrammar";

const fix = (t: string) => run(t).map((f) => f.suggestions[0]);
describe("analyzeSpanishGrammar", () => {
  it("dequeísmo y queísmo", () => {
    expect(fix("Creo de que sí")).toEqual(["Creo que"]);
    expect(fix("Me alegro que vengas")).toEqual(["Me alegro de que"]);
  });
  it("haber impersonal, redundancias y locuciones", () => {
    expect(fix("habían muchas")).toEqual(["había muchas"]);
    expect(fix("hubieron problemas")).toEqual(["hubo"]);
    expect(fix("más mejor")).toEqual(["mejor"]);
    expect(fix("subir arriba")).toEqual(["subir"]);
    expect(fix("en base a esto")).toEqual(["con base en"]);
  });
  it("tildes eliminadas por la RAE", () => { expect(fix("Sólo uno")).toEqual(["Solo"]); });
  it("texto correcto no se marca", () => { expect(run("Creo que había muchas razones, de hecho.")).toEqual([]); });
});
