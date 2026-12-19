// Stop: antes de dar por terminada una tarea, typecheck y pruebas relacionadas con los archivos TS cambiados (AGENTS.md).
import { spawnSync } from "node:child_process";
import { block, failing, readInput, root } from "./hookInput";

if (readInput().stop_hook_active) process.exit(0); // ya se avisó una vez: no encadenar bloqueos

const git = (args: string[]) => spawnSync("git", args, { cwd: root, encoding: "utf8" }).stdout?.split("\n") ?? [];
const changed = [...new Set([...git(["diff", "--name-only", "HEAD"]), ...git(["ls-files", "--others", "--exclude-standard"])])]
  .filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes("node_modules/"));
if (changed.length === 0) process.exit(0);

const tsc = failing("bunx", ["tsc", "-b"]);
if (tsc) block(`bun run typecheck falla:\n${tsc}`);
const tests = failing("bunx", ["vitest", "related", ...changed, "--run", "--silent", "--passWithNoTests"]);
if (tests) block(`Fallan pruebas relacionadas con los cambios:\n${tests}`);
