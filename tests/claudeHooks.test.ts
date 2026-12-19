import { describe, expect, it } from "vitest";
import { afterEdit, weight } from "../scripts/claude/guardBaselines";

describe("guarda de líneas base", () => {
  it("crece al agregar entradas o subir contadores, no al quitar", () => {
    const base = { "a.tsx": { button: 2 }, _nota: "x" };
    expect(weight({ ...base, "b.tsx": { button: 1 } })).toBeGreaterThan(weight(base));
    expect(weight({ "a.tsx": { button: 3 } })).toBeGreaterThan(weight(base));
    expect(weight({ "a.tsx": { button: 1 } })).toBeLessThan(weight(base));
    expect(weight({ files: ["x"] })).toBeGreaterThan(weight({ files: [] }));
  });
  it("aplica Edit y Write", () => {
    expect(afterEdit('{"n":1}', { content: '{"n":2}' })).toBe('{"n":2}');
    expect(afterEdit('{"n":1}', { old_string: "1", new_string: "0" })).toBe('{"n":0}');
    expect(afterEdit("{}", {})).toBeNull();
  });
});
