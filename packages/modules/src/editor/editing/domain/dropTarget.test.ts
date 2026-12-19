import { describe, expect, it } from "vitest";
import { dropTarget } from "./dropTarget";

const blocks = [
  { id: "a", top: 0, bottom: 20 },
  { id: "b", top: 30, bottom: 50 },
  { id: "c", top: 60, bottom: 80 },
];

describe("dropTarget (RF-7)", () => {
  it("primer bloque: mitad superior antes, inferior después; por encima de todo, antes del primero", () => {
    expect(dropTarget(5, blocks)).toEqual({ id: "a", side: "before" });
    expect(dropTarget(15, blocks)).toEqual({ id: "a", side: "after" });
    expect(dropTarget(-40, blocks)).toEqual({ id: "a", side: "before" });
  });

  it("último bloque: por debajo de todo cae después del último", () => {
    expect(dropTarget(75, blocks)).toEqual({ id: "c", side: "after" });
    expect(dropTarget(500, blocks)).toEqual({ id: "c", side: "after" });
  });

  it("un hueco entre bloques cae antes del siguiente", () => {
    expect(dropTarget(25, blocks)).toEqual({ id: "b", side: "before" });
    expect(dropTarget(55, blocks)).toEqual({ id: "c", side: "before" });
  });

  it("sin bloques no hay destino", () => {
    expect(dropTarget(10, [])).toBeNull();
  });
});
