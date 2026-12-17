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
