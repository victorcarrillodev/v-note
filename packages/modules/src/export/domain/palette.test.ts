import { describe, it, expect } from "vitest";
import * as mod from "../index";

describe("módulo export", () => {
  it("exporta la hoja con paleta (spec 006)", () => {
    for (const name of ["buildExportCss", "EXPORT_CHIPS", "EXPORT_BLOCK_COLORS"]) expect(mod, name).toHaveProperty(name);
  });
});
