// @vitest-environment node
import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import config from "../vite.config";

describe("configuración de Vite del escritorio", () => {
  it("lee los .env desde la raíz del monorepo, donde vive .env.local con VITE_GOOGLE_CLIENT_SECRET", () => {
    const root = resolve(__dirname, "../../..");
    expect(existsSync(resolve(root, "brand.config.json"))).toBe(true);
    expect(config.envDir).toBeDefined();
    expect(resolve(String(config.envDir))).toBe(root);
  });
});
