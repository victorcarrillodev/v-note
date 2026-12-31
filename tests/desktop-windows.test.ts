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

  it("vnote-db usa reintentos ante bloqueos transitorios de Windows al borrar y renombrar", () => {
    const backupFs = read("crates/vnote-db/src/backup_fs.rs");
    const assets = read("crates/vnote-db/src/assets.rs");
    expect(backupFs).toContain("rename_with_retry");
    expect(backupFs).toContain("remove_file_with_retry");
    expect(assets).toContain("rename_with_retry");
    expect(assets).toContain("remove_file_with_retry");
  });

  it("backup_folder respeta VNOTE_CONFIG_DIR y tolera CRLF en backup-folder.txt", () => {
    const bf = read("src/commands/backup_folder.rs");
    expect(bf).toContain("VNOTE_CONFIG_DIR");
    expect(bf).toContain(".trim().to_string()");
  });

  it("vnote-runner fuerza UTF-8 en Java e incluye variables MSVC/SDK sin filtrar secretos", () => {
    const runner = read("crates/vnote-runner/src/lib.rs");
    expect(runner).toContain("-Dfile.encoding=UTF-8");
    expect(runner).toContain("-Dstdout.encoding=UTF-8");
    expect(runner).toContain("-Dstderr.encoding=UTF-8");
    for (const v of ["VCINSTALLDIR", "WindowsSdkDir", "UniversalCRTSdkDir", "LIBPATH", "ProgramW6432"]) {
      expect(runner).toContain(`"${v}"`);
    }
    expect(runner).toContain("recv_timeout");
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

describe("videos de bienvenida en Windows (WebView2 y Tauri)", () => {
  const stems = [
    "welcome-1-bauhaus-codigo",
    "welcome-2-pop-diagramas",
    "welcome-3-memphis-estudio",
    "welcome-4-chevron-datos",
    "welcome-5-material-temas",
  ];

  it("la CSP de Tauri permite media-src e img-src locales para http://tauri.localhost y blob:", () => {
    const { csp } = JSON.parse(read("tauri.conf.json")).app.security;
    expect(csp["media-src"]).toContain("'self'");
    expect(csp["media-src"]).toContain("blob:");
    expect(csp["img-src"]).toContain("'self'");
    expect(csp["img-src"]).toContain("data:");
  });

  it("los 5 videos empaquetados tienen cabeceras válidas y los MP4 llevan faststart (moov antes de mdat)", () => {
    for (const stem of stems) {
      const mp4 = readFileSync(new URL(`../packages/modules/src/settings/ui/identity/videos/${stem}.mp4`, import.meta.url));
      const webm = readFileSync(new URL(`../packages/modules/src/settings/ui/identity/videos/${stem}.webm`, import.meta.url));
      const poster = readFileSync(new URL(`../packages/modules/src/settings/ui/identity/videos/${stem}-poster.webp`, import.meta.url));

      // ISO BMFF MP4: ftyp en el inicio y átomo moov antes de mdat (+faststart para WebView2 sin Range seek al final)
      expect(mp4.subarray(4, 8).toString("ascii")).toBe("ftyp");
      const moovIdx = mp4.indexOf(Buffer.from("moov"));
      const mdatIdx = mp4.indexOf(Buffer.from("mdat"));
      expect(moovIdx).toBeGreaterThan(0);
      expect(mdatIdx).toBeGreaterThan(moovIdx);

      // WebM (EBML magic bytes 0x1A 0x45 0xDF 0xA3)
      expect([...webm.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);

      // WebP poster (RIFF .... WEBP)
      expect(poster.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(poster.subarray(8, 12).toString("ascii")).toBe("WEBP");
    }
  });

  it(".gitattributes marca mp4, webm y webp como binarios para evitar corrupción CRLF en Windows", () => {
    const attrs = readFileSync(new URL("../.gitattributes", import.meta.url), "utf8");
    expect(attrs).toMatch(/^\*\.mp4\s+binary\s*$/m);
    expect(attrs).toMatch(/^\*\.webm\s+binary\s*$/m);
    expect(attrs).toMatch(/^\*\.webp\s+binary\s*$/m);
  });
});
