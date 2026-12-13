import { describe, expect, it } from "vitest";
import { gridSample, lttbIndexes } from "./sample";

describe("muestreo (T-012)", () => {
  it("LTTB conserva extremos, orden y el pico", () => {
    const ys = Array.from({ length: 1000 }, (_, i) => (i === 500 ? 100 : Math.sin(i / 20)));
    const idx = lttbIndexes(ys, 50);
    expect(idx).toHaveLength(50);
    expect(idx[0]).toBe(0); expect(idx.at(-1)).toBe(999);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(idx).toContain(500);
  });
  it("no reduce si ya cabe", () => { expect(lttbIndexes([1, 2, 3], 10)).toEqual([0, 1, 2]); });
  it("la rejilla promedia por celda y respeta la serie", () => {
    const pts = Array.from({ length: 2000 }, (_, i) => ({ x: i, y: i % 100, r: null, series: i % 2, label: "" }));
    const out = gridSample(pts, 100);
    expect(out.length).toBeLessThanOrEqual(2 * 100);
    expect(new Set(out.map((p) => p.series))).toEqual(new Set([0, 1]));
    expect(gridSample(pts.slice(0, 5), 100)).toHaveLength(5);
  });
});
