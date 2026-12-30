import { describe, it, expect } from "vitest";
import { extractInlineTags, extractPageLinks, parseInlineTokens, parseStickyLines, toggleChecklistLine } from "./markdown";

describe("stickies/domain/markdown", () => {
  it("parsea checklists, viñetas y texto normal", () => {
    const lines = parseStickyLines("- [ ] Pendiente\n- [x] Hecho\n* Elemento\nTexto normal");
    expect(lines).toEqual([
      { kind: "check", lineIndex: 0, checked: false, text: "Pendiente" },
      { kind: "check", lineIndex: 1, checked: true, text: "Hecho" },
      { kind: "bullet", lineIndex: 2, text: "Elemento" },
      { kind: "text", lineIndex: 3, text: "Texto normal" },
    ]);
  });

  it("alterna una casilla por índice sin alterar otras líneas", () => {
    const body = "- [ ] Uno\n- [x] Dos\nTexto";
    const once = toggleChecklistLine(body, 0);
    expect(once).toBe("- [x] Uno\n- [x] Dos\nTexto");
    expect(toggleChecklistLine(once, 1)).toBe("- [x] Uno\n- [ ] Dos\nTexto");
    expect(toggleChecklistLine(body, 2)).toBe(body);
    expect(toggleChecklistLine(body, 99)).toBe(body);
  });

  it("parsea tokens en línea (negrita, cursiva, código, [[enlace]] y #etiqueta)", () => {
    const tokens = parseInlineTokens("Ver **tema** con *detalle*, `x=1`, [[Redes]] #estudio");
    expect(tokens).toEqual([
      { kind: "text", text: "Ver " },
      { kind: "bold", text: "tema" },
      { kind: "text", text: " con " },
      { kind: "italic", text: "detalle" },
      { kind: "text", text: ", " },
      { kind: "code", text: "x=1" },
      { kind: "text", text: ", " },
      { kind: "link", target: "Redes" },
      { kind: "text", text: " " },
      { kind: "tag", tag: "estudio" },
    ]);
  });

  it("extrae etiquetas y enlaces únicos del cuerpo", () => {
    const body = "Repasar [[SO]] y [[Redes]] #Examen #examen\n- [ ] Leer [[SO]] #Sistemas";
    expect(extractInlineTags(body)).toEqual(["Examen", "Sistemas"]);
    expect(extractPageLinks(body)).toEqual(["SO", "Redes"]);
  });

  it("normaliza saltos de línea CRLF de Windows en checklist y texto", () => {
    const crlf = "- [ ] Pendiente\r\n- [x] Hecho\r\nTexto";
    expect(parseStickyLines(crlf)).toEqual([
      { kind: "check", lineIndex: 0, checked: false, text: "Pendiente" },
      { kind: "check", lineIndex: 1, checked: true, text: "Hecho" },
      { kind: "text", lineIndex: 2, text: "Texto" },
    ]);
    expect(toggleChecklistLine(crlf, 0)).toBe("- [x] Pendiente\n- [x] Hecho\nTexto");
  });
});
