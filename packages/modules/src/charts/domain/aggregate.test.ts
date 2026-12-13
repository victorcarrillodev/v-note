import { describe, expect, it } from "vitest";
import type { Property, QueryRow } from "@vnote/modules/content";
import { aggregate, keysOf } from "./aggregate";

const props = [{ id: "p1", name: "Tipo" }, { id: "p2", name: "Monto" }, { id: "p3", name: "Fecha" }] as unknown as Property[];
const row = (title: string, values: QueryRow["values"]): QueryRow => ({ pageId: title, title, position: "a", values });
const rows = [
  row("r1", { p1: "A", p2: 10, p3: { start: "2024-02-01" } }), row("r2", { p1: "A", p2: 30, p3: { start: "2024-01-01" } }),
  row("r3", { p1: "B", p2: 5, p3: null }), row("r4", { p1: ["A", "B"], p2: null, p3: { start: "2024-01-01" } }),
] as QueryRow[];
const src = (o: object) => ({ databaseId: "d", x: "p1", y: "p2", fn: "sum" as const, ...o });

describe("agregaciones (T-011)", () => {
  it("suma, promedio, mínimo, máximo y conteo", () => {
    const get = (fn: "sum" | "avg" | "min" | "max" | "count") => aggregate(rows, props, src({ fn })).rows.map((r) => r[1]);
    expect(get("sum")).toEqual([40, 5]); // A: 10+30 (r4 vacío), B: 5
    expect(get("avg")).toEqual([20, 5]);
    expect(get("min")).toEqual([10, 5]);
    expect(get("max")).toEqual([30, 5]);
    expect(get("count")).toEqual([3, 2]); // las etiquetas múltiples cuentan en cada grupo
  });
  it("conteo de filas con y = count", () => {
    const t = aggregate(rows, props, src({ y: "count", fn: "count" }));
    expect(t.columns).toEqual(["Tipo", "Conteo"]);
  });
  it("una serie por valor de agrupación y huecos nulos", () => {
    const t = aggregate(rows, props, src({ x: "p3", group: "p1" }));
    expect(t.columns).toEqual(["Fecha", "A", "B"]);
    expect(t.rows[0]![0]).toBe("2024-01-01"); // las fechas se ordenan
    expect(t.rows.at(-1)![0]).toBe("(vacío)");
  });
  it("sin filas devuelve tabla vacía y las claves manejan tipos", () => {
    expect(aggregate([], props, src({})).rows).toEqual([]);
    expect(keysOf(null)).toEqual(["(vacío)"]);
    expect(keysOf(true)).toEqual(["true"]);
    expect(aggregate(rows, props, src({ x: "title", fn: "count" })).rows).toHaveLength(4);
  });
});
