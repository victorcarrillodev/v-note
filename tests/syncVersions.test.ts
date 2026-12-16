import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { syncAppVersions, updateCargoPackageVersion } from "../scripts/sync-versions.mjs";
import { extractNotes } from "../scripts/extract-release-notes.mjs";

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("sync-versions", () => {
  it("actualiza únicamente la versión de [package] en Cargo.toml", () => {
    const toml = `[package]\nname = "vnote-desktop"\nversion = "0.1.0"\n\n[dependencies]\nserde = { version = "1" }\n`;
    const next = updateCargoPackageVersion(toml, "0.2.3");
    expect(next).toContain('version = "0.2.3"');
    expect(next).toContain('serde = { version = "1" }');
  });

  it("sincroniza tauri.conf.json y Cargo.toml desde package.json y soporta --check", () => {
    const root = mkdtempSync(join(tmpdir(), "vnote-ver-"));
    dirs.push(root);
    const tauriDir = join(root, "apps/desktop/src-tauri");
    mkdirSync(tauriDir, { recursive: true });
    writeFileSync(join(root, "apps/desktop/package.json"), JSON.stringify({ name: "@vnote/desktop", version: "0.4.0" }));
    writeFileSync(join(tauriDir, "tauri.conf.json"), JSON.stringify({ productName: "app", version: "0.1.0" }));
    writeFileSync(join(tauriDir, "Cargo.toml"), '[package]\nname = "vnote-desktop"\nversion = "0.1.0"\n');

    const checkBefore = syncAppVersions(root, { checkOnly: true });
    expect(checkBefore.outOfSync).toHaveLength(2);

    const applied = syncAppVersions(root);
    expect(applied.updated).toHaveLength(2);
    expect(JSON.parse(readFileSync(join(tauriDir, "tauri.conf.json"), "utf8")).version).toBe("0.4.0");
    expect(readFileSync(join(tauriDir, "Cargo.toml"), "utf8")).toContain('version = "0.4.0"');

    const checkAfter = syncAppVersions(root, { checkOnly: true });
    expect(checkAfter.outOfSync).toHaveLength(0);
  });
});

describe("extract-release-notes", () => {
  it("extrae la sección exacta del CHANGELOG.md de un módulo", () => {
    const dir = mkdtempSync(join(tmpdir(), "vnote-notes-"));
    dirs.push(dir);
    writeFileSync(
      join(dir, "CHANGELOG.md"),
      "# @vnote/desktop\n\n## 0.2.0\n\n### Minor Changes\n\n- Nuevo corrector\n\n## 0.1.0\n\n- Inicial\n",
    );
    expect(extractNotes(dir, "0.2.0")).toBe("### Minor Changes\n\n- Nuevo corrector");
    expect(extractNotes(dir, "0.1.0")).toBe("- Inicial");
    expect(extractNotes(dir, "9.9.9")).toBe("Release 9.9.9");
  });
});
