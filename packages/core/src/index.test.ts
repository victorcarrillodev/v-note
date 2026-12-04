import { describe, it, expect } from "vitest";
import * as pkg from "./index";

describe("@vnote/core", () => {
  it("el paquete carga y expone la marca", () => {
    expect(pkg).toBeDefined();
    expect(pkg).toHaveProperty("brand");
  });
});
