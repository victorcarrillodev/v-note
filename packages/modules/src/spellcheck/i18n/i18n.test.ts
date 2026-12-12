// T-23 (S12): los textos del corrector existen en es y en, con las mismas claves, y el shell los incluye.
import { describe, it, expect } from "vitest";
import { findMissingKeys } from "../../shell/i18n/keys";
import { resources } from "../../shell/i18n";
import { spellcheckEsMX } from "./es-MX";
import { spellcheckEn } from "./en";

describe("i18n del corrector", () => {
  it("español e inglés tienen exactamente las mismas claves", () => {
    expect(findMissingKeys(spellcheckEsMX, spellcheckEn)).toEqual({ missingInB: [], missingInA: [] });
  });
  it("ningún texto está vacío", () => {
    const empty = (o: Record<string, unknown>): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? empty(v as Record<string, unknown>).map((s) => `${k}.${s}`) : v === "" ? [k] : []));
    expect([...empty(spellcheckEsMX), ...empty(spellcheckEn)]).toEqual([]);
  });
  it("el shell incluye los textos del corrector en ambos idiomas", () => {
    expect(resources["es-MX"].translation).toMatchObject(spellcheckEsMX);
    expect(resources.en.translation).toMatchObject(spellcheckEn);
  });
});
