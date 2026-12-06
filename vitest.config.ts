import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    include: ["tests/**/*.test.ts", "packages/*/src/**/*.test.{ts,tsx}", "packages/*/tests/**/*.test.{ts,tsx}", "apps/*/src/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "spikes/**", "**/dist/**"],
    // Las pruebas de componentes de la interfaz necesitan DOM; el resto corre en Node.
    environmentMatchGlobs: [["packages/ui/**", "jsdom"], ["packages/modules/src/**/ui/**", "jsdom"], ["packages/modules/src/shell/**", "jsdom"], ["packages/shared/src/design/**", "jsdom"], ["packages/shared/src/html/**", "jsdom"], ["packages/shared/src/i18n/**", "jsdom"], ["packages/shared/src/testing/**", "jsdom"], ["packages/shared/src/feedback/**", "jsdom"], ["apps/**", "jsdom"]],
    // La suite completa corre cientos de pruebas de interfaz a la vez; con 5 s algunas flujos largos fallan por carga, no por error.
    testTimeout: 20_000,
    hookTimeout: 60_000,
    setupFiles: ["./tests/setup-dom.ts"],
  },
});
