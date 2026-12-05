// R-024 (prueba primero): ningún componente fija el cursor en línea; todo pasa por las clases de utilidad (plan 004, §6.1).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { repoRoot, uiSourceFiles } from "@vnote/shared/testing";


describe("cursor en línea", () => {
  it("no hay `cursor:` dentro de objetos de estilo en ningún componente", () => {
    const hits: string[] = [];
    for (const f of uiSourceFiles(/\.tsx$/)) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => { if (/style=\{\{[^]*?\bcursor\s*:|^\s*cursor\s*:\s*["'`]|[{,]\s*cursor\s*:\s*["'`a-z]/i.test(line) && !/\bcursor-(pointer|not-allowed|grab|default|text|move)\b/.test(line.replace(/cursor\s*:/g, "X"))) hits.push(`${relative(repoRoot, f)}:${i + 1}`); });
    }
    expect(hits).toEqual([]);
  });
});
