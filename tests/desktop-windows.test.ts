import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../apps/desktop/src-tauri/${p}`, import.meta.url), "utf8");

describe("escritorio en Windows", () => {
  const main = read("src/main.rs");

  it("la versión publicada no abre una consola junto a la ventana", () => {
    expect(main).toMatch(/^#!\[cfg_attr\(not\(debug_assertions\), windows_subsystem = "windows"\)\]/m);
  });

  it("las direcciones se abren con el manejador de protocolos, no con explorer (falla con parámetros)", () => {
    const appFs = read("src/commands/app_fs.rs");
    const open = appFs.slice(appFs.indexOf("fn open_in_browser"), appFs.indexOf("fn open_release_url"));
    expect(open).toContain("fn open_in_browser");
    expect(open).toContain("url.dll,FileProtocolHandler");
    expect(open).not.toContain('"explorer"');
  });

  it("los procesos del ejecutor de código no abren ventanas de consola", () => {
    const runner = read("crates/vnote-runner/src/lib.rs");
    expect(runner).toContain("CREATE_NO_WINDOW");
    expect(runner.match(/hide_console\(&mut /g)).toHaveLength(2);
  });
});

describe("configuración de marca del instalador", () => {
  it("conserva las opciones de la ventana de tauri.conf.json (--config reemplaza el arreglo entero)", async () => {
    // @ts-expect-error script .mjs sin tipos
    const { brandOverrides } = await import("../scripts/brand-overrides.mjs");
    const base = JSON.parse(read("tauri.conf.json")).app.windows;
    const windows = JSON.parse(brandOverrides()).app.windows;
    expect(windows.map(({ title, ...w }: { title: string }) => w)).toEqual(base.map(({ title, ...w }: { title: string }) => w));
    expect(windows[0].dragDropEnabled).toBe(false);
  });
});

describe("workflow de publicación de escritorio", () => {
  it("inyecta VITE_GOOGLE_CLIENT_SECRET y aplica brand-overrides en release.yml", () => {
    const workflow = readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
    expect(workflow).toContain("VITE_GOOGLE_CLIENT_SECRET: ${{ secrets.GOOGLE_CLIENT_SECRET }}");
    expect(workflow).toContain("scripts/brand-overrides.mjs");
  });
});
