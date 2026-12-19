// Devuelve el JSON de --config de Tauri con el nombre de brand.config.json (única fuente), sin escribirlo en tauri.conf.json.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function brandOverrides() {
  const read = (rel) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"));
  const brand = read("../brand.config.json");
  // --config reemplaza el arreglo `windows` entero (JSON Merge Patch): se copia el de tauri.conf.json y solo cambia el título.
  const windows = read("../apps/desktop/src-tauri/tauri.conf.json").app.windows.map((w) => (w.label === "main" ? { ...w, title: brand.name } : w));
  return JSON.stringify({ productName: brand.name, identifier: brand.appId, app: { windows } });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(brandOverrides());
