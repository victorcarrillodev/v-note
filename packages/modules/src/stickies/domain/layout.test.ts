import { describe, it, expect } from "vitest";
import {
  clampStickyPosition,
  clampStickySize,
  MAX_STICKY_HEIGHT,
  MAX_STICKY_WIDTH,
  MIN_STICKY_HEIGHT,
  MIN_STICKY_WIDTH,
  nextFreeCanvasPosition,
  reorderGridIds,
  snapToGrid,
} from "./layout";

describe("stickies/domain/layout", () => {
  it("ajusta valores a la rejilla cuando snap está activo", () => {
    expect(snapToGrid(25, 16, true)).toBe(32);
    expect(snapToGrid(23, 16, true)).toBe(16);
    expect(snapToGrid(25, 16, false)).toBe(25);
  });

  it("limita tamaño mínimo/máximo y coordenadas no negativas", () => {
    expect(clampStickySize(50, 40)).toEqual({ width: MIN_STICKY_WIDTH, height: MIN_STICKY_HEIGHT });
    expect(clampStickySize(2000, 1500)).toEqual({ width: MAX_STICKY_WIDTH, height: MAX_STICKY_HEIGHT });
    expect(clampStickyPosition(-30, 15.6)).toEqual({ x: 0, y: 16 });
  });

  it("reordena IDs en la cuadrícula", () => {
    expect(reorderGridIds(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(reorderGridIds(["a", "b", "c"], "d", "a")).toEqual(["a", "b", "c"]);
    expect(reorderGridIds(["a", "b", "c"], "b", "b")).toEqual(["a", "b", "c"]);
  });

  it("evita apilar notas nuevas en la misma coordenada del lienzo", () => {
    const first = nextFreeCanvasPosition([]);
    expect(first).toEqual({ x: 40, y: 40 });
    const second = nextFreeCanvasPosition([first]);
    expect(second).toEqual({ x: 72, y: 72 });
  });
});
