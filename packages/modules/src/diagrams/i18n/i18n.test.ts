import { describe, expect, it } from "vitest";
import { findMissingKeys } from "../../shell/i18n/keys";
import { resources } from "../../shell/i18n";
import { diagramsEsMX } from "./es-MX";
import { diagramsEn } from "./en";

function emptyValues(obj: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") {
      if (!v.trim()) out.push(key);
    } else if (v && typeof v === "object") {
      out.push(...emptyValues(v as Record<string, unknown>, key));
    }
  }
  return out;
}

describe("i18n de diagrams", () => {
  it("es-MX y en tienen exactamente las mismas claves", () => {
    expect(findMissingKeys(diagramsEsMX, diagramsEn)).toEqual({ missingInB: [], missingInA: [] });
  });

  it("no hay valores vacíos", () => {
    expect(emptyValues(diagramsEsMX)).toEqual([]);
    expect(emptyValues(diagramsEn)).toEqual([]);
  });

  it("shell registra los textos de diagrams en ambos idiomas", () => {
    expect(resources["es-MX"].translation).toMatchObject(diagramsEsMX);
    expect(resources.en.translation).toMatchObject(diagramsEn);
  });
});
