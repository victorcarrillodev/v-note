// T-5 (S6): formato .txt del diccionario personal.
import { describe, it, expect } from "vitest";
import { normalizeWord, parseWordList, serializeWordList } from "./wordList";

describe("normalizeWord", () => {
  it("recorta, pasa a minúsculas y normaliza Unicode (NFC)", () => {
    expect(normalizeWord("  Canción ")).toBe("canción");
    expect(normalizeWord("canción")).toBe("canción");
  });
});

describe("parseWordList", () => {
  it("ignora líneas vacías, comentarios (#) y CRLF", () => {
    expect(parseWordList("uno\r\n\r\n# nota\r\ndos\n")).toEqual(["dos", "uno"]);
  });
  it("quita duplicados (sin distinguir mayúsculas) y ordena de forma estable", () => {
    expect(parseWordList("Zeta\nalfa\nZETA\nÁrbol\nalfa")).toEqual(["alfa", "zeta", "árbol"]);
  });
});

describe("serializeWordList", () => {
  it("una palabra por línea, ordenada, con salto final; vacío = cadena vacía", () => {
    expect(serializeWordList(["b", "a", "b"])).toBe("a\nb\n");
    expect(serializeWordList([])).toBe("");
  });
  it("ida y vuelta estable (determinista)", () => {
    const txt = serializeWordList(["kubernetes", "vite", "tauri"]);
    expect(serializeWordList(parseWordList(txt))).toBe(txt);
  });
  it("conserva etiquetas opcionales de idioma y es compatible con líneas simples", () => {
    expect(parseWordList("Kubernetes\ttech\nkubernetes\nDeploy\ten\ncasa\tes")).toEqual([
      "casa\tes",
      "deploy\ten",
      "kubernetes\ttech",
    ]);
    expect(serializeWordList(["deploy\ten", "alfa"])).toBe("alfa\ndeploy\ten\n");
  });
});
