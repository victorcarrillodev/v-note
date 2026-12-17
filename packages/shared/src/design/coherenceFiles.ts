import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { repoRoot, uiSourceFiles } from "../testing/uiFiles";
import { declaredVars } from "./coherence";

/** Archivos de interfaz que vigilan las puertas: fuera `shared/design` (ahí vive el sistema) y las pruebas. */
export const coherenceFiles = (): string[] => uiSourceFiles(/\.(?:tsx?|css)$/, { skipDesign: true });

const SKIP_DIR = new Set(["node_modules", "dist", "target", "src-tauri"]);
const walkSource = (dir: string, out: string[] = []): string[] => {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (!SKIP_DIR.has(ent.name)) walkSource(join(dir, ent.name), out);
    } else if (/\.(?:tsx?|css)$/.test(ent.name)) {
      out.push(join(dir, ent.name));
    }
  }
  return out;
};

/** Código fuente de todo el monorepo (para saber qué variables CSS se declaran, aunque sea desde dominio o desde el propio sistema). */
const allSource = (): string[] => ["packages", "apps"].flatMap((d) => walkSource(join(repoRoot, d)));

/** Todas las variables CSS declaradas en el repo (tokens, hojas de estilo y estilos en línea). */
export function definedVars(): Set<string> {
  return new Set(allSource().flatMap((f) => declaredVars(readFileSync(f, "utf8"))));
}
/** Archivos del propio sistema de diseño (no entran en las líneas base, pero tampoco pueden usar variables inexistentes). */
export const designFiles = (): string[] => allSource().filter((f) => /[\\/]shared[\\/]src[\\/]design[\\/]/.test(f) && !/\.test\./.test(f));
export { repoRoot };
