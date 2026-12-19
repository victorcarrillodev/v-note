// Utilidades compartidas por los hooks de Claude Code (.claude/settings.json).
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

export type HookInput = { tool_input?: { file_path?: string; content?: string; old_string?: string; new_string?: string; replace_all?: boolean }; stop_hook_active?: boolean };

export const readInput = (): HookInput => {
  try { return JSON.parse(readFileSync(0, "utf8")) as HookInput; } catch { return {}; }
};

export const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

/** Ejecuta una orden en la raíz; devuelve la salida combinada si falla, o null si pasa. */
export function failing(cmd: string, args: string[]): string | null {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8" });
  if (r.status === 0) return null;
  return `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n").slice(-40).join("\n");
}

/** Avisa al agente (exit 2 hace que Claude lea stderr) y termina. */
export function block(message: string): never {
  console.error(message);
  process.exit(2);
}
