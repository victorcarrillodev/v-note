// T-040, T-041 (spec 015, RF-12, RF-13): cuándo tomar una instantánea y cuántas conservar.
import { describe, expect, it } from "vitest";
import { MAX_SNAPSHOTS_PER_PAGE, SNAPSHOT_INTERVAL_MS, prune, shouldSnapshot } from "./snapshots";

const MIN = 60 * 1000;

describe("shouldSnapshot (T-040)", () => {
  it("el umbral es de 10 minutos", () => expect(SNAPSHOT_INTERVAL_MS).toBe(10 * MIN));
  it("sin instantánea previa, siempre toca", () => expect(shouldSnapshot(null, 0)).toBe(true));
  it("antes de 10 minutos no toca", () => {
    expect(shouldSnapshot(1_000, 1_000)).toBe(false);
    expect(shouldSnapshot(1_000, 1_000 + 10 * MIN - 1)).toBe(false);
  });
  it("a los 10 minutos justos o después, toca", () => {
    expect(shouldSnapshot(1_000, 1_000 + 10 * MIN)).toBe(true);
    expect(shouldSnapshot(1_000, 1_000 + 60 * MIN)).toBe(true);
  });
  it("si el reloj retrocedió, toca (no se congela el historial)", () => expect(shouldSnapshot(10 * MIN, 5 * MIN)).toBe(true));
});

describe("prune (T-041)", () => {
  const snap = (id: string, createdAt: number) => ({ id, pageId: "p", createdAt });

  it("el máximo por página es 50", () => expect(MAX_SNAPSHOTS_PER_PAGE).toBe(50));
  it("con 50 o menos no descarta nada y las ordena de la más nueva a la más vieja", () => {
    const list = [snap("a", 1), snap("c", 3), snap("b", 2)];
    expect(prune(list, 50).map((s) => s.id)).toEqual(["c", "b", "a"]);
  });
  it("con más de 50 descarta primero las más antiguas", () => {
    const list = Array.from({ length: 53 }, (_, i) => snap(`s${i}`, i));
    const kept = prune(list, 50);
    expect(kept).toHaveLength(50);
    expect(kept.map((s) => s.createdAt)).not.toContain(0);
    expect(kept.map((s) => s.createdAt)).not.toContain(2);
    expect(kept[0]!.createdAt).toBe(52);
    expect(kept.at(-1)!.createdAt).toBe(3);
  });
  it("a igual fecha decide el id, así siempre se conservan las mismas", () => {
    const list = [snap("a", 5), snap("b", 5), snap("c", 5)];
    expect(prune(list, 2).map((s) => s.id)).toEqual(["c", "b"]);
    expect(prune([...list].reverse(), 2).map((s) => s.id)).toEqual(["c", "b"]);
  });
  it("no muta la lista de entrada y un máximo negativo no conserva nada", () => {
    const list = [snap("a", 1), snap("b", 2)];
    prune(list, 1);
    expect(list.map((s) => s.id)).toEqual(["a", "b"]);
    expect(prune(list, -1)).toEqual([]);
  });
  it("protege instantáneas de conflicto frente a instantáneas automáticas más nuevas sin exceder el tope", () => {
    const conflict = { id: "c1", pageId: "p", createdAt: 1, sourceDeviceName: "Windows", sourceKind: "sync_merge" as const };
    const autos = Array.from({ length: 50 }, (_, i) => snap(`a${i}`, i + 10));
    const kept = prune([conflict, ...autos], 50);
    expect(kept).toHaveLength(50);
    expect(kept.some((s) => s.id === "c1")).toBe(true);
    // Se descartó la automática más antigua (a0), no la de conflicto
    expect(kept.some((s) => s.id === "a0")).toBe(false);
  });
});
