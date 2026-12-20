import { describe, expect, it } from "vitest";
import { parseInlineRuns, stripInlineFormat } from "./inlineFormat";

describe("inlineFormat (Spec 017, T-005)", () => {
  it("tokeniza negrita, cursiva y código sin HTML", () => {
    expect(parseInlineRuns("Usa **hash** con *costo* `O(1)`")).toEqual([
      { kind: "plain", text: "Usa " },
      { kind: "bold", text: "hash" },
      { kind: "plain", text: " con " },
      { kind: "italic", text: "costo" },
      { kind: "plain", text: " " },
      { kind: "code", text: "O(1)" },
    ]);
  });

  it("conserva texto plano si no hay cierre válido", () => {
    expect(parseInlineRuns("a *sin cerrar")).toEqual([{ kind: "plain", text: "a *sin cerrar" }]);
    expect(parseInlineRuns("")).toEqual([]);
  });

  it("stripInlineFormat devuelve texto limpio", () => {
    expect(stripInlineFormat("**Inicio**: `main()` en *C*")).toBe("Inicio: main() en C");
  });
});
