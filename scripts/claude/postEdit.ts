// PostToolUse (Edit|Write): tras editar código de la app corre las pruebas de arquitectura; tras editar textos, la paridad es/en.
import { relative } from "node:path";
import { block, failing, readInput, root } from "./hookInput";

const file = readInput().tool_input?.file_path;
if (!file) process.exit(0);
const rel = relative(root, file);
if (!/^(packages|apps)\/.*\.(ts|tsx)$/.test(rel) || rel.includes("/node_modules/") || rel.includes("/dist/")) process.exit(0);

const tests = ["tests/architecture.test.ts", "tests/architecture.modules.test.ts"];
if (rel.includes("/i18n/")) tests.push("packages/modules/src/shell/i18n/i18n.test.tsx");
const out = failing("bunx", ["vitest", "run", ...tests, "--silent"]);
if (out) block(`Tras editar ${rel} fallan reglas de arquitectura o de i18n (lee docs/architecture.md):\n${out}`);
