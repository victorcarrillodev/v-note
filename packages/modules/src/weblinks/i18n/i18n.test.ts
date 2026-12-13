// T-006 (spec 010): textos es/en con las mismas claves y presentes en el shell.
import { describe, it, expect } from "vitest";
import { findMissingKeys } from "../../shell/i18n/keys";
import { resources } from "../../shell/i18n";
import { weblinksEsMX } from "./es-MX";
import { weblinksEn } from "./en";

describe("i18n de ligas", () => {
  it("mismas claves y el shell las incluye", () => {
    expect(findMissingKeys(weblinksEsMX, weblinksEn)).toEqual({ missingInB: [], missingInA: [] });
    expect(resources["es-MX"].translation).toMatchObject(weblinksEsMX);
    expect(resources.en.translation).toMatchObject(weblinksEn);
  });
});
