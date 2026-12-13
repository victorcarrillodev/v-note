// T-075 (RF-11.1): los textos de gráficas existen en es y en, con las mismas claves, y el shell los incluye.
import { describe, expect, it } from "vitest";
import { findMissingKeys } from "../../shell/i18n/keys";
import { resources } from "../../shell/i18n";
import { CHART_TYPES } from "../domain/spec";
import { FAMILIES } from "../domain/chartTypes";
import { chartsEsMX } from "./es-MX";
import { chartsEn } from "./en";

describe("i18n de gráficas", () => {
  it("español e inglés tienen exactamente las mismas claves", () => {
    expect(findMissingKeys(chartsEsMX, chartsEn)).toEqual({ missingInB: [], missingInA: [] });
  });
  it("ningún texto está vacío", () => {
    const empty = (o: Record<string, unknown>): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? empty(v as Record<string, unknown>).map((s) => `${k}.${s}`) : v === "" ? [k] : []));
    expect([...empty(chartsEsMX), ...empty(chartsEn)]).toEqual([]);
  });
  it("hay nombre para cada tipo y cada familia", () => {
    for (const t of CHART_TYPES) { expect(chartsEsMX.charts.types).toHaveProperty(t); expect(chartsEn.charts.types).toHaveProperty(t); }
    for (const f of FAMILIES) expect(chartsEsMX.charts.families).toHaveProperty(f);
  });
  it("el shell incluye los textos en ambos idiomas", () => {
    expect(resources["es-MX"].translation).toMatchObject(chartsEsMX);
    expect(resources.en.translation).toMatchObject(chartsEn);
  });
});
