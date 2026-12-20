import { describe, it, expect } from "vitest";
import { editDistance, rankSuggestions } from "./rankSuggestions";

describe("rankSuggestions", () => {
  it("calcula distancia Damerau-Levenshtein", () => {
    expect(editDistance("teh", "the")).toBe(1);
    expect(editDistance("casa", "casa")).toBe(0);
    expect(editDistance("cassa", "casa")).toBe(1);
  });

  it("prioriza tildes faltantes sobre otros candidatos", () => {
    expect(rankSuggestions("aqui", ["aqúi", "aquí", "aqua"])[0]).toBe("aquí");
  });

  it("prioriza transposiciones y letras dobles con bono de frecuencia", () => {
    expect(rankSuggestions("probelma", ["probelmas", "problema"])[0]).toBe("problema");
    expect(rankSuggestions("cassa", ["caza", "casa"])[0]).toBe("casa");
    expect(rankSuggestions("teh", ["tea", "the", "ten"])[0]).toBe("the");
  });

  it("prioriza partición válida de palabras pegadas y limita resultados a max", () => {
    expect(rankSuggestions("decasa", ["escasa", "de casa"])[0]).toBe("de casa");
    expect(rankSuggestions("x", ["a", "b", "c", "d", "e", "f", "g"], 5)).toHaveLength(5);
  });
});
