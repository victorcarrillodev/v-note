import { describe, expect, it } from "vitest";
import { findMissingKeys } from "../../shell/i18n/keys";
import { resources } from "../../shell/i18n";
import { stickiesEsMX } from "./es-MX";
import { stickiesEn } from "./en";

describe("i18n de sticky notes", () => {
  it("español e inglés tienen exactamente las mismas claves", () => {
    expect(findMissingKeys(stickiesEsMX, stickiesEn)).toEqual({ missingInB: [], missingInA: [] });
  });

  it("ningún texto está vacío", () => {
    const empty = (o: Record<string, unknown>): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" && v
          ? empty(v as Record<string, unknown>).map((s) => `${k}.${s}`)
          : v === ""
            ? [k]
            : [],
      );
    expect([...empty(stickiesEsMX), ...empty(stickiesEn)]).toEqual([]);
  });

  it("el shell incluye los textos en ambos idiomas", () => {
    expect(resources["es-MX"].translation).toMatchObject(stickiesEsMX);
    expect(resources.en.translation).toMatchObject(stickiesEn);
  });
});
