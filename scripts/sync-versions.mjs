import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export function updateCargoPackageVersion(toml, nextVersion) {
  return toml.replace(
    /(\[package\][\s\S]*?\bversion\s*=\s*")([^"]+)(")/,
    `$1${nextVersion}$3`,
  );
}

export function syncAppVersions(rootDir, opts = {}) {
  const apps = ["apps/desktop", "apps/mobile"];
  const updated = [];
  const outOfSync = [];

  for (const appRel of apps) {
    const pkgPath = join(rootDir, appRel, "package.json");
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    const version = pkg.version;
    if (typeof version !== "string" || !version.trim()) continue;

    const tauriConfPath = join(rootDir, appRel, "src-tauri", "tauri.conf.json");
    if (existsSync(tauriConfPath)) {
      const raw = readFileSync(tauriConfPath, "utf8");
      const conf = JSON.parse(raw);
      if (conf.version !== version) {
        if (opts.checkOnly) {
          outOfSync.push(tauriConfPath);
        } else {
          conf.version = version;
          writeFileSync(tauriConfPath, `${JSON.stringify(conf, null, 2)}\n`, "utf8");
          updated.push(tauriConfPath);
        }
      }
    }

    const cargoPath = join(rootDir, appRel, "src-tauri", "Cargo.toml");
    if (existsSync(cargoPath)) {
      const raw = readFileSync(cargoPath, "utf8");
      const next = updateCargoPackageVersion(raw, version);
      if (next !== raw) {
        if (opts.checkOnly) {
          outOfSync.push(cargoPath);
        } else {
          writeFileSync(cargoPath, next, "utf8");
          updated.push(cargoPath);
        }
      }
    }
  }

  return { updated, outOfSync };
}

if (import.meta.main || process.argv[1]?.endsWith("sync-versions.mjs")) {
  const checkOnly = process.argv.includes("--check");
  const rootDir = resolve(process.cwd());
  const { updated, outOfSync } = syncAppVersions(rootDir, { checkOnly });
  if (checkOnly && outOfSync.length > 0) {
    console.error("Versiones desincronizadas:\n" + outOfSync.join("\n"));
    process.exit(1);
  }
  if (updated.length > 0) {
    console.log("Versiones sincronizadas:\n" + updated.join("\n"));
  } else {
    console.log("Versiones Tauri/Cargo al día.");
  }
}
