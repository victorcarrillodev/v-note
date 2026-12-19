// PreToolUse (Edit|Write): las líneas base de arquitectura y coherencia solo pueden encoger (AGENTS.md).
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { block, readInput, root } from "./hookInput";

export const BASELINES = [
  "tests/architecture.legacy.json",
  "packages/shared/src/design/coherence.baseline.json",
  "packages/shared/src/design/looseValues.baseline.json",
  "packages/shared/src/design/cssAllowlist.json",
];

/** Tamaño de una línea base: cada texto cuenta 1 y cada número su valor (las claves `_nota` no cuentan). */
export function weight(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") return 1;
  if (Array.isArray(v)) return v.reduce<number>((s, x) => s + weight(x), 0);
  if (v && typeof v === "object") return Object.entries(v).reduce((s, [k, x]) => (k.startsWith("_") ? s : s + 1 + weight(x)), 0);
  return 0;
}

/** Texto resultante de la edición, o null si no se puede calcular. */
export function afterEdit(before: string, input: NonNullable<ReturnType<typeof readInput>["tool_input"]>): string | null {
  if (typeof input.content === "string") return input.content;
  if (typeof input.old_string !== "string" || typeof input.new_string !== "string") return null;
  return input.replace_all ? before.split(input.old_string).join(input.new_string) : before.replace(input.old_string, () => input.new_string!);
}

if (import.meta.main) {
  const input = readInput().tool_input;
  const file = input?.file_path;
  if (!input || !file || !BASELINES.includes(relative(root, resolve(file)))) process.exit(0);
  const before = existsSync(file) ? readFileSync(file, "utf8") : "{}";
  const after = afterEdit(before, input);
  let grows = true;
  try { grows = after === null || weight(JSON.parse(after)) > weight(JSON.parse(before)); } catch { /* JSON inválido: se bloquea */ }
  if (grows) block(`${relative(root, file)} solo puede encoger: corrige el código en vez de ampliar la línea base.`);
}
