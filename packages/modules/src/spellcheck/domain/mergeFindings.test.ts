import { describe, it, expect } from "vitest";
import { mergeFindings } from "./mergeFindings";

describe("mergeFindings", () => {
  it("añade hallazgos externos que no solapan los locales", () => {
    const res = mergeFindings(
      [{ text: "cassa", start: 0, end: 5, kind: "spelling", suggestions: ["casa"], isError: true }],
      [{ text: "an user", start: 10, end: 17, kind: "grammar", suggestions: ["a user"], source: "local" }],
    );
    expect(res).toHaveLength(2);
    expect(res[0]?.text).toBe("cassa");
    expect(res[1]).toMatchObject({ text: "an user", kind: "grammar", suggestions: ["a user"], isError: true });
  });

  it("no duplica tramos solapados y prioriza sugerencias de la nube", () => {
    const res = mergeFindings(
      [{ text: "en base a", start: 0, end: 9, kind: "grammar", suggestions: ["con base en"], isError: true }],
      [{ text: "en base a", start: 0, end: 9, kind: "grammar", suggestions: ["sobre la base de", "con base en"], source: "cloud" }],
    );
    expect(res).toHaveLength(1);
    expect(res[0]?.suggestions).toEqual(["sobre la base de", "con base en"]);
  });

  it("en fuente local conserva primero las sugerencias existentes y añade las nuevas hasta 5", () => {
    const res = mergeFindings(
      [{ text: "x", start: 0, end: 1, kind: "spelling", suggestions: ["a", "b"], isError: true }],
      [{ text: "x", start: 0, end: 1, kind: "spelling", suggestions: ["c", "b", "d", "e", "f"], source: "local" }],
    );
    expect(res[0]?.suggestions).toEqual(["a", "b", "c", "d", "e"]);
  });
});
