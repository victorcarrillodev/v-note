import { describe, it, expect } from "vitest";
import { splitPairs, suggestSplits } from "./joinedWords";
import { FakeEngine } from "./testSupport/fakes";

describe("palabras pegadas", () => {
  it("splitPairs descarta partes de una letra que no son palabras", () => {
    expect(splitPairs("abc")).toEqual([]);
    expect(splitPairs("avez")).toEqual([["a", "vez"], ["av", "ez"]]);
  });
  it("sugiere la partición cuyas dos partes existen", async () => {
    const engine = new FakeEngine({ "es-MX": ["de", "casa", "por", "favor", "a", "ver"] });
    await engine.load("es-MX");
    expect(await suggestSplits("decasa", ["es-MX"], engine)).toEqual(["de casa"]);
    expect(await suggestSplits("porfavor", ["es-MX"], engine)).toEqual(["por favor"]);
    expect(await suggestSplits("aver", ["es-MX"], engine)).toEqual(["a ver"]);
    expect(await suggestSplits("xyzzy", ["es-MX"], engine)).toEqual([]);
  });
});
