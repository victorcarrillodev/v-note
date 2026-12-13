import { describe, expect, it } from "vitest";
import { buildScene } from "./buildScene";
import { CHART_INFO } from "./chartTypes";
import { buildDataset } from "./dataset";
import { filterOpsFor, filterValue } from "./filterOps";
import { makeFormatter } from "./format";
import { sampleSpec } from "./samples";
import { CHART_TYPES, parseSpec, serializeSpec } from "./spec";

describe("datos de ejemplo (RF-1.2)", () => {
  for (const t of CHART_TYPES) {
    it(`${t}: el ejemplo dibuja sin avisos de datos faltantes y viaja en el JSON`, () => {
      const spec = sampleSpec(t);
      const ds = buildDataset(spec);
      expect(CHART_INFO[t].needs(ds, spec), t).toBeNull();
      expect(buildScene(spec, ds, 400, makeFormatter("es")).shapes.length).toBeGreaterThan(3);
      const back = parseSpec(serializeSpec(spec));
      expect(back.kind === "ok" && back.spec.type).toBe(t);
    });
  }
  it("los datos de ejemplo son deterministas", () => { expect(serializeSpec(sampleSpec("histogram"))).toBe(serializeSpec(sampleSpec("histogram"))); });
});

describe("operadores de filtro (RF-4.4)", () => {
  it("cada tipo ofrece operadores del motor y los valores se convierten", () => {
    expect(filterOpsFor("number").map((o) => o.op)).toContain("gt");
    expect(filterOpsFor("title").map((o) => o.op)).toEqual(["is", "contains"]);
    expect(filterOpsFor("files")).toEqual([]);
    expect(filterValue("number", "3,5")).toBe(3.5);
    expect(filterValue("number", "x")).toBeUndefined();
    expect(filterValue("text", " ")).toBeUndefined();
    expect(filterValue("bool", "true")).toBe(true);
  });
});
