// Mapa «necesito… → uso…» de la skill `vnote-ui`, generado desde los componentes reales (spec 011, T-012).
// Uso: `bun packages/shared/src/design/build-skill.ts`. Una prueba falla si el archivo generado está desactualizado.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const dir = resolve(__dirname, "controls");

// Primera frase del comentario de documentación que precede a `export function Nombre`, o vacío si no tiene.
function docOf(src: string, name: string): string {
  const at = src.search(new RegExp(`export function ${name}\\b`));
  const before = src.slice(0, at).trimEnd();
  if (at < 0 || !before.endsWith("*/")) return "";
  const body = before.slice(before.lastIndexOf("/**") + 3, -2);
  const text = body.replace(/^\s*\*\s?/gm, "").trim().replace(/\s+/g, " ");
  return text.split(/(?<=\.)\s/)[0] ?? "";
}

export function buildComponentMap(): string {
  const rows: string[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".tsx") && !x.includes(".test.")).sort()) {
    const src = readFileSync(join(dir, f), "utf8");
    for (const m of src.matchAll(/export function ([A-Z]\w+)/g)) rows.push(`| \`${m[1]}\` | ${docOf(src, m[1]!) || "—"} | \`controls/${f}\` |`);
  }
  return [
    "<!-- Generado por packages/shared/src/design/build-skill.ts. No lo edites a mano. -->",
    "# Componentes del sistema (`@vnote/shared/design`)",
    "",
    "| Componente | Para qué sirve | Archivo |",
    "|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}
