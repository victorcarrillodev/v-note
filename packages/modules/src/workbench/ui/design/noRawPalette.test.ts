// U-134 a U-140 (RF-11.2): los avisos usan los tokens semánticos, nunca la paleta cruda de Tailwind.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { uiSourceFiles } from "@vnote/shared/testing";

describe("sin colores crudos de la paleta de Tailwind", () => {
  it("ningún componente usa red/amber/green/sky/blue-NNN", () => {
    const bad = uiSourceFiles(/\.tsx$/)
      .filter((f) => /(?<![\w-])(?:bg|text|border|ring)-(?:red|amber|green|sky|blue)-\d{2,3}/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
