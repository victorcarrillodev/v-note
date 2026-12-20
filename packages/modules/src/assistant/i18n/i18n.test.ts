// T-077 (spec 015): textos del asistente en es/en con las mismas claves y registrados en el shell.
import { describe, it, expect } from "vitest";
import { findMissingKeys } from "../../shell/i18n/keys";
import { resources } from "../../shell/i18n";
import { assistantEsMX } from "./es-MX";
import { assistantEn } from "./en";

describe("i18n del asistente", () => {
  it("mismas claves y el shell las incluye", () => {
    expect(findMissingKeys(assistantEsMX, assistantEn)).toEqual({ missingInB: [], missingInA: [] });
    expect(resources["es-MX"].translation).toMatchObject(assistantEsMX);
    expect(resources.en.translation).toMatchObject(assistantEn);
  });
});
