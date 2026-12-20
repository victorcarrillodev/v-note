import { describe, expect, it } from "vitest";
import { sketchDiamondPath, sketchEllipsePath, sketchRectPath, sketchSegmentPath } from "./sketchPath";

describe("sketchPath determinista (Spec 017, T-005)", () => {
  it("genera el mismo trazo para la misma semilla y distinto para semillas distintas", () => {
    const a1 = sketchRectPath(140, 60, "node-1");
    const a2 = sketchRectPath(140, 60, "node-1");
    const b = sketchRectPath(140, 60, "node-2");
    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
    expect(a1).toContain("M ");
    expect(a1).toContain("Q ");
  });

  it("produce paths SVG válidos para segmento, rombo y elipse", () => {
    expect(sketchSegmentPath(0, 0, 100, 0, "e1")).toMatch(/^M .+ Q .+$/);
    expect(sketchDiamondPath(140, 80, "d1")).toContain("Q ");
    expect(sketchEllipsePath(120, 60, "o1")).toMatch(/^M .+ Q .+ Z$/);
  });
});
