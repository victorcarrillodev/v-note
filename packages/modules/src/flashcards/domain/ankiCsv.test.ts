// T-071 (spec 015, RF-24): CSV para Anki con frente, reverso y etiquetas, escapando comillas y saltos de línea.
import { describe, expect, it } from "vitest";
import { ankiCsv } from "./ankiCsv";

describe("ankiCsv", () => {
  it("empieza con la cabecera de Anki y una fila por tarjeta", () => {
    const csv = ankiCsv([{ front: "TCP", back: "Protocolo fiable", tags: ["Redes"] }]);
    expect(csv).toBe("#separator:comma\n#html:false\n#tags column:3\nTCP,Protocolo fiable,Redes\n");
  });

  it("escapa comillas, comas y saltos de línea", () => {
    const csv = ankiCsv([{ front: 'Dice "hola", ¿no?', back: "línea 1\nlínea 2", tags: [] }]);
    expect(csv.split("\n").slice(3).join("\n")).toBe('"Dice ""hola"", ¿no?","línea 1\nlínea 2",\n');
  });

  it("las etiquetas van separadas por espacio y sin espacios internos", () => {
    const csv = ankiCsv([{ front: "a", back: "b", tags: ["Sistemas operativos", " Parcial 1 ", ""] }]);
    expect(csv.trimEnd().split("\n").at(-1)).toBe("a,b,Sistemas_operativos Parcial_1");
  });

  it("sin tarjetas solo queda la cabecera", () => {
    expect(ankiCsv([])).toBe("#separator:comma\n#html:false\n#tags column:3\n");
  });
});
