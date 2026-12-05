import { brandPlugin } from "../../packages/modules/src/workbench/ui/identity/brandPlugin";
import { themeBootPlugin } from "../../packages/modules/src/workbench/ui/theme/bootPlugin";
import { pyodideAssets } from "../../packages/modules/src/workbench/ui/runner/pyodidePlugin";
import { defineConfig, type Plugin } from "vite";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";

// En un worker no existe `document`: se fuerza la variante sin DOM de decode-named-character-reference (igual que en web y escritorio).
const noDomEntities = (): Plugin => ({
  name: "vnote:no-dom-entities",
  enforce: "pre",
  async resolveId(id, importer, options) {
    if (id !== "decode-named-character-reference") return null;
    const r = await this.resolve(id, importer, { ...options, skipSelf: true });
    return r && r.id.endsWith("index.dom.js") ? { ...r, id: r.id.replace(/index\.dom\.js$/, "index.js") } : r;
  },
});

// Tauri 2 mobile carga este frontend en el webview de Android/iOS. TAURI_DEV_HOST lo fija `tauri android|ios dev` para que el dispositivo alcance al servidor.
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [themeBootPlugin(), brandPlugin(), pyodideAssets(), tailwindcss()],
  clearScreen: false,
  envDir: resolve(__dirname, "../.."),
  worker: { format: "es", plugins: () => [noDomEntities()] },
  optimizeDeps: { exclude: ["@sqlite.org/sqlite-wasm"] },
  server: { port: 1450, strictPort: true, host: host || false, ...(host ? { hmr: { protocol: "ws", host, port: 1451 } } : {}) },
});
