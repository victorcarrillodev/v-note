// Hook de edición (spec 011, T-013): tras editar un archivo de interfaz avisa si suma infracciones de coherencia
// por encima de su línea base. Uso: `bun packages/shared/src/design/check-file.ts <archivo>` o con el JSON del hook por stdin.
// Sale con 2 (el aviso llega al agente) solo si hay infracciones nuevas; en cualquier otro caso, en silencio.
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { RULES, RULE_HELP, scanCoherence } from "./coherence";
import { coherenceFiles, definedVars, repoRoot } from "./coherenceFiles";

const fromStdin = (): string | undefined => {
  try { return (JSON.parse(readFileSync(0, "utf8")) as { tool_input?: { file_path?: string } }).tool_input?.file_path; } catch { return undefined; }
};
const target = process.argv[2] ?? fromStdin();
if (!target) process.exit(0);

const file = resolve(target);
if (!coherenceFiles().includes(file)) process.exit(0); // no es interfaz vigilada

const rel = relative(repoRoot, file);
const baseline: Record<string, Partial<Record<string, number>>> = JSON.parse(readFileSync(resolve(__dirname, "coherence.baseline.json"), "utf8"));
const counts = scanCoherence(readFileSync(file, "utf8"), definedVars());
const over = RULES.filter((r) => counts[r] > (baseline[rel]?.[r] ?? 0));
if (over.length === 0) process.exit(0);
console.error([`Coherencia de UI en ${rel} (invoca la skill vnote-ui):`, ...over.map((r) => `- ${r} (${counts[r]} > ${baseline[rel]?.[r] ?? 0}): ${RULE_HELP[r]}`)].join("\n"));
process.exit(2);
