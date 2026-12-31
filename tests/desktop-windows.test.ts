import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../apps/desktop/src-tauri/${p}`, import.meta.url), "utf8");
const readRoot = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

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

  it("incluye bundle.publisher y bundle.copyright no vacíos derivados de brand.config.json (RF-2)", async () => {
    // @ts-expect-error script .mjs sin tipos
    const { brandOverrides } = await import("../scripts/brand-overrides.mjs");
    const brand = JSON.parse(readRoot("brand.config.json"));
    const expectedBrand = brand.publisher || brand.name;
    const overrides = JSON.parse(brandOverrides());
    expect(typeof overrides.bundle?.publisher).toBe("string");
    expect(overrides.bundle.publisher.trim().length).toBeGreaterThan(0);
    expect(overrides.bundle.publisher).toContain(expectedBrand);
    expect(typeof overrides.bundle?.copyright).toBe("string");
    expect(overrides.bundle.copyright.trim().length).toBeGreaterThan(0);
    expect(overrides.bundle.copyright).toContain(expectedBrand);
    expect(readRoot("scripts/brand-overrides.mjs")).not.toContain(`"${brand.name}"`);
  });

  it("brand-overrides.mjs soporta --out <archivo> para escribir el JSON en disco (RF-2)", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "vnote-brand-"));
    const outFile = join(tmpDir, "tauri.brand.json");
    try {
      const r = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/brand-overrides.mjs", import.meta.url)), "--out", outFile], {
        encoding: "utf8",
      });
      expect(r.status).toBe(0);
      expect(existsSync(outFile)).toBe(true);
      const parsed = JSON.parse(readFileSync(outFile, "utf8"));
      expect(parsed.productName).toBeTruthy();
      expect(parsed.bundle?.publisher).toBeTruthy();
      expect(parsed.bundle?.copyright).toBeTruthy();
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("configuración NSIS y WebView2 en tauri.conf.json (RF-1)", () => {
  const conf = JSON.parse(read("tauri.conf.json"));

  it("usa embedBootstrapper para WebView2 (no downloadBootstrapper)", () => {
    expect(conf.bundle.windows.webviewInstallMode.type).toBe("embedBootstrapper");
  });

  it("mantiene installMode en both y define installerIcon y uninstallerIcon", () => {
    expect(conf.bundle.windows.nsis.installMode).toBe("both");
    expect(conf.bundle.windows.nsis.installerIcon).toBe("icons/icon.ico");
    expect(conf.bundle.windows.nsis.uninstallerIcon).toBe("icons/icon.ico");
  });
});

describe("workflow de publicación de escritorio", () => {
  it("inyecta VITE_GOOGLE_CLIENT_SECRET y aplica brand-overrides en release.yml", () => {
    const workflow = readRoot(".github/workflows/release.yml");
    expect(workflow).toContain("VITE_GOOGLE_CLIENT_SECRET: ${{ secrets.GOOGLE_CLIENT_SECRET }}");
    expect(workflow).toContain("scripts/brand-overrides.mjs");
  });

  it("genera archivo JSON con brand-overrides --out, pasa --config sin JSON inline y ejecuta verify-nsis.mjs en windows-latest (RF-2/RF-3)", () => {
    const workflow = readRoot(".github/workflows/release.yml");
    expect(workflow).toMatch(/scripts\/brand-overrides\.mjs\s+--out\s+"?[^\s"]+\.json"?/);
    expect(workflow).not.toMatch(/--config\s+'[^']*'/);
    expect(workflow).toMatch(/--config\s+"?[^\s'"]+\.json"?|--config\s+\$\{\{\s*steps\.brand\.outputs\./);
    const steps = workflow.split(/\n\s+- name:/);
    const verifyStep = steps.find((s) => s.includes("scripts/verify-nsis.mjs"));
    expect(verifyStep).toBeDefined();
    expect(verifyStep).toContain("windows-latest");
  });

  it("build-installer.mjs pasa --config por archivo JSON, verifica makensis en --windows y valida los .exe generados (RF-2/RF-3)", () => {
    const script = readRoot("scripts/build-installer.mjs");
    expect(script).not.toMatch(/["']--config["']\s*,\s*brandOverrides\(\)/);
    expect(script).toMatch(/\.json/);
    expect(script).toMatch(/writeFileSync|--out|writeBrandOverrides/);
    expect(script).toContain("verify-nsis.mjs");
    expect(script).toMatch(/inspectMakensisHdrInfo|HDRINFO|checkMakensis/);
    expect(script).toMatch(/verifyNsisExe|verify-nsis\.mjs/);
  });
});

describe("verificador de instaladores NSIS (RF-3)", () => {
  const verifyNsisUrl = "../scripts/verify-nsis.mjs";

  it("inspectMakensisHdrInfo acepta NSIS_MAX_STRLEN=1024 sin NSIS_CONFIG_LOG y rechaza 8192 o NSIS_CONFIG_LOG", async () => {
    const { inspectMakensisHdrInfo } = await import(verifyNsisUrl);

    const validHdr = [
      "Size of first header is 28 bytes.",
      "Size of main header is 300 bytes.",
      "Size of each section is 2072 bytes.",
      "Defined symbols: __GLOBAL__,NSIS_CHAR_SIZE=2,NSIS_CONFIG_CRC_SUPPORT,NSIS_MAX_STRLEN=1024,NSIS_PTR_SIZE=4",
    ].join("\n");
    const validResult = inspectMakensisHdrInfo(validHdr);
    expect(validResult.ok).toBe(true);
    expect(validResult.errors ?? []).toHaveLength(0);

    const badStrlenHdr = [
      "Size of first header is 28 bytes.",
      "Size of main header is 300 bytes.",
      "Size of each section is 16408 bytes.",
      "Defined symbols: __GLOBAL__,NSIS_CHAR_SIZE=2,NSIS_CONFIG_CRC_SUPPORT,NSIS_MAX_STRLEN=8192,NSIS_PTR_SIZE=4",
    ].join("\n");
    const badStrlenResult = inspectMakensisHdrInfo(badStrlenHdr);
    expect(badStrlenResult.ok).toBe(false);
    expect((badStrlenResult.errors ?? []).join("\n")).toMatch(/8192|NSIS_MAX_STRLEN/i);

    const badLogHdr = [
      "Size of first header is 28 bytes.",
      "Size of main header is 300 bytes.",
      "Size of each section is 2072 bytes.",
      "Defined symbols: __GLOBAL__,NSIS_CHAR_SIZE=2,NSIS_CONFIG_LOG,NSIS_MAX_STRLEN=1024,NSIS_PTR_SIZE=4",
    ].join("\n");
    const badLogResult = inspectMakensisHdrInfo(badLogHdr);
    expect(badLogResult.ok).toBe(false);
    expect((badLogResult.errors ?? []).join("\n")).toMatch(/NSIS_CONFIG_LOG/i);
  });

  it("verifyNsisExe aprueba el instalador recompilado 0.5.2-beta.0 (ABI 1024, sección Install > 0 KB, ícono y embedBootstrapper)", async () => {
    const { verifyNsisExe } = await import(verifyNsisUrl);
    expect(typeof verifyNsisExe).toBe("function");

    const setupExe = fileURLToPath(new URL("../releases/0.5.2-beta.0/v-note_0.5.2-beta.0_x64-setup.exe", import.meta.url));
    if (!existsSync(setupExe) || statSync(setupExe).size <= 1_000_000) {
      // En checkouts sin Git LFS hidratado el archivo es un puntero de texto (< 1000 bytes).
      return;
    }

    const report = await verifyNsisExe(setupExe);
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.details.stubMaxStrlen).toBe(1024);
    expect(report.details.headerMaxStrlen).toBe(1024);
    const installSec = report.details.sections?.find((s: { name: string }) => s.name.toLowerCase() === "install");
    expect(installSec?.size_kb).toBeGreaterThan(10_000);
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
