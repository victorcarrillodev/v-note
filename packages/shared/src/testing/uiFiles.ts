// Archivos de interfaz del monorepo (para las pruebas que vigilan reglas de diseño sobre TODA la UI).
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

export const repoRoot = resolve(__dirname, "../../../..");

const walk = (dir: string): string[] =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === "node_modules" || n === "dist" || n === "target") return [];
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

/** Código de interfaz: `shared`, la capa `ui` (y `workbench`) de cada módulo y `apps/*`. Rutas absolutas. */
export function uiSourceFiles(extPattern: RegExp, opts: { includeTests?: boolean; skipDesign?: boolean } = {}): string[] {
  const roots = [
    ...walk(join(repoRoot, "packages/shared/src")),
    ...walk(join(repoRoot, "packages/modules/src")).filter((f) => relative(join(repoRoot, "packages/modules/src"), f).split(sep).some((s) => s === "ui") || f.includes(`${sep}workbench${sep}`)),
    ...walk(join(repoRoot, "apps")).filter((f) => f.includes(`${sep}src${sep}`) && !f.includes(`${sep}src-tauri${sep}`)),
  ];
  return roots.filter((f) => extPattern.test(f) && (opts.includeTests || !/\.test\./.test(f)) && !(opts.skipDesign && /[\\/]design[\\/]/.test(f)));
}
