import { describe, it, expect } from "vitest";
import { analyzeEnglishGrammar } from "./englishGrammar";

const fixes = (t: string) => analyzeEnglishGrammar(t).map((f) => [f.text, f.suggestions[0]]);

describe("analyzeEnglishGrammar", () => {
  it("detecta a/an, should of, alot, your/its e i minúscula", () => {
    expect(fixes("This is a error in an user.")).toEqual([
      ["a error", "an error"],
      ["an user", "a user"],
    ]);
    expect(fixes("You should of checked alot.")).toEqual([
      ["should of", "should have"],
      ["alot", "a lot"],
    ]);
    expect(fixes("Your right and its not valid.")).toEqual([
      ["Your right", "You're right"],
      ["its not", "it's not"],
    ]);
    expect(fixes("i think it works.")).toEqual([["i think", "I think"]]);
  });

  it("no marca texto correcto ni código inline", () => {
    expect(analyzeEnglishGrammar("This is an error for a user. I think it's valid.")).toEqual([]);
    expect(analyzeEnglishGrammar("Use `a error` and `an user` in tests.")).toEqual([]);
  });
});
