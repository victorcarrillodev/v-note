import { describe, it, expect } from "vitest";
import { autoCorrectWord } from "./autoCorrect";
import { isMexicanism } from "./mexicanisms";

describe("autoCorrectWord", () => {
  it("corrige respetando mayúsculas", () => {
    expect(autoCorrectWord("tambien")).toBe("también");
    expect(autoCorrectWord("Tambien")).toBe("También");
    expect(autoCorrectWord("TAMBIEN")).toBe("TAMBIÉN");
    expect(autoCorrectWord("aver")).toBe("a ver");
  });
  it("no toca palabras válidas", () => { expect(autoCorrectWord("casa")).toBeUndefined(); });
  it("mexicanismos", () => { expect(isMexicanism("Ahorita")).toBe(true); expect(isMexicanism("casa")).toBe(false); });
});
