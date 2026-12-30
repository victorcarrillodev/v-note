// Devuelve el JSON de --config de Tauri con los datos de brand.config.json (única fuente), sin escribirlo en tauri.conf.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function brandOverrides() {
  const read = (rel) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"));
  const brand = read("../brand.config.json");
  const publisher = brand.publisher || brand.name;
  // --config reemplaza el arreglo `windows` entero (JSON Merge Patch): se copia el de tauri.conf.json y solo cambia el título.
  const windows = read("../apps/desktop/src-tauri/tauri.conf.json").app.windows.map((w) => (w.label === "main" ? { ...w, title: brand.name } : w));
  return JSON.stringify({
    productName: brand.name,
    identifier: brand.appId,
    app: { windows },
    bundle: { publisher, copyright: `Copyright © ${publisher}` },
  });
}

export function writeBrandOverrides(outPath) {
  const json = brandOverrides();
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, json, "utf8");
  return json;
}

function isCliEntrypoint(metaUrl) {
  if (!process.argv[1]) return false;
  const argPath = resolve(process.argv[1]);
  const selfPath = resolve(fileURLToPath(metaUrl));
  return process.platform === "win32" ? argPath.toLowerCase() === selfPath.toLowerCase() : argPath === selfPath;
}

if (isCliEntrypoint(import.meta.url)) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  if (outIdx !== -1) {
    const outPath = args[outIdx + 1];
    if (!outPath) {
      console.error("Uso: node scripts/brand-overrides.mjs [--out <ruta.json>]");
      process.exit(1);
    }
    writeBrandOverrides(outPath);
  } else {
    process.stdout.write(brandOverrides());
  }
}
