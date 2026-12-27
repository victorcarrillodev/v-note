import { describe, it, expect } from "vitest";
import {
  boundsForSelection,
  clampNoteToGroup,
  clampStickyPosition,
  clampStickySize,
  expandGroupToFit,
  findDropGroup,
  MAX_STICKY_HEIGHT,
  MAX_STICKY_WIDTH,
  MIN_STICKY_HEIGHT,
  MIN_STICKY_WIDTH,
  moveGroupWithNotes,
  nextFreeCanvasPosition,
  reconcileNotesInGroups,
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

  it("encuentra el grupo destino al soltar una nota (RF-72)", () => {
    const groups = [
      { id: "g1", x: 100, y: 100, width: 320, height: 240 },
      { id: "g2", x: 500, y: 100, width: 320, height: 240 },
    ];
    expect(findDropGroup({ x: 140, y: 160, width: 200, height: 150 }, groups)).toBe("g1");
    expect(findDropGroup({ x: 520, y: 120, width: 200, height: 150 }, groups)).toBe("g2");
    expect(findDropGroup({ x: 900, y: 900, width: 200, height: 150 }, groups)).toBeNull();
  });

  it("mueve un grupo y todas sus notas conservando el offset relativo (RF-73)", () => {
    const group = { id: "g1", x: 100, y: 100, width: 320, height: 240 };
    const notes = [
      { id: "n1", groupId: "g1", x: 120, y: 140, width: 180, height: 120 },
      { id: "n2", groupId: "g2", x: 600, y: 200, width: 180, height: 120 },
      { id: "n3", groupId: null, x: 50, y: 50, width: 180, height: 120 },
    ];
    const result = moveGroupWithNotes(group, 40, -20, notes);
    expect(result.group).toMatchObject({ x: 140, y: 80 });
    expect(result.notes.find((n) => n.id === "n1")).toMatchObject({ x: 160, y: 120 });
    expect(result.notes.find((n) => n.id === "n2")).toMatchObject({ x: 600, y: 200 });
    expect(result.notes.find((n) => n.id === "n3")).toMatchObject({ x: 50, y: 50 });
  });

  it("crece el grupo cuando una nota rebasa y nunca encoge solo (RF-74)", () => {
    const group = { id: "g1", x: 100, y: 100, width: 320, height: 240 };
    const overflowing = [{ id: "n1", groupId: "g1", x: 300, y: 250, width: 200, height: 150 }];
    const expanded = expandGroupToFit(group, overflowing);
    expect(expanded.x + expanded.width).toBeGreaterThanOrEqual(500);
    expect(expanded.y + expanded.height).toBeGreaterThanOrEqual(400);

    const largeGroup = { id: "g1", x: 100, y: 100, width: 600, height: 500 };
    const smallNote = [{ id: "n1", groupId: "g1", x: 120, y: 140, width: 180, height: 120 }];
    const notShrunk = expandGroupToFit(largeGroup, smallNote);
    expect(notShrunk.width).toBe(600);
    expect(notShrunk.height).toBe(500);
  });

  it("mantiene una nota dentro de los límites de su grupo (RF-78)", () => {
    const group = { id: "g1", x: 100, y: 100, width: 320, height: 240 };
    const clamped = clampNoteToGroup({ x: 50, y: 300, width: 180, height: 120 }, group);
    expect(clamped.x).toBeGreaterThanOrEqual(group.x);
    expect(clamped.y).toBeGreaterThanOrEqual(group.y);
    expect(clamped.x + 180).toBeLessThanOrEqual(group.x + group.width);
    expect(clamped.y + 120).toBeLessThanOrEqual(group.y + group.height);
  });

  it("calcula el rectángulo envolvente para una selección de notas (RF-80)", () => {
    const bounds = boundsForSelection([
      { x: 100, y: 120, width: 180, height: 120 },
      { x: 350, y: 260, width: 200, height: 140 },
    ]);
    expect(bounds.x).toBeLessThanOrEqual(100);
    expect(bounds.y).toBeLessThanOrEqual(120);
    expect(bounds.x + bounds.width).toBeGreaterThanOrEqual(550);
    expect(bounds.y + bounds.height).toBeGreaterThanOrEqual(400);
  });

  it("reconcilia notas con groupId existente recolocándolas dentro de su grupo y limpiando grupos inexistentes (RF-81, RF-82)", () => {
    const groups = [{ id: "g1", x: 100, y: 100, width: 320, height: 240 }];
    const notes = [
      { id: "n1", groupId: "g1", x: 10, y: 10, width: 180, height: 120 },
      { id: "n2", groupId: "missing", x: 500, y: 500, width: 180, height: 120 },
    ];
    const reconciled = reconcileNotesInGroups(notes, groups);
    const n1 = reconciled.find((n) => n.id === "n1")!;
    const n2 = reconciled.find((n) => n.id === "n2")!;
    expect(n1.groupId).toBe("g1");
    expect(n1.x).toBeGreaterThanOrEqual(100);
    expect(n1.y).toBeGreaterThanOrEqual(100);
    expect(n2.groupId).toBeNull();
  });
});
