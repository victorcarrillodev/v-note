// Spec 011 (T-012): la skill `vnote-ui` no puede quedarse con un mapa de componentes viejo.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildComponentMap } from "./skillMap";

const skill = resolve(__dirname, "../../../../.claude/skills/vnote-ui");

describe("skill vnote-ui", () => {
  it("el mapa de componentes coincide con los componentes reales (regenera con bun packages/shared/src/design/build-skill.ts)", () => {
    expect(readFileSync(resolve(skill, "references/componentes.md"), "utf8")).toBe(buildComponentMap());
  });
  it("tiene nombre y descripción, y se enlaza desde AGENTS.md", () => {
    const md = readFileSync(resolve(skill, "SKILL.md"), "utf8");
    expect(md).toMatch(/^---\nname: vnote-ui\ndescription: .+\n---/);
    expect(existsSync(resolve(skill, "references/componentes.md"))).toBe(true);
    expect(readFileSync(resolve(skill, "../../../AGENTS.md"), "utf8")).toContain("vnote-ui");
  });
});
