// Regenera `coherence.baseline.json` y `cssAllowlist.json` (uso: `bun packages/shared/src/design/build-coherence-baseline.ts`).
// Solo debe ejecutarse para REDUCIR: al migrar un archivo se quitan sus entradas; nunca se agregan.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { repoRoot } from "../testing/uiFiles";
import { RULES, scanCoherence, type Rule } from "./coherence";
import { coherenceFiles, definedVars } from "./coherenceFiles";

const defined = definedVars();
const out: Record<string, Partial<Record<Rule, number>>> = {};
for (const p of coherenceFiles()) {
  const r = scanCoherence(readFileSync(p, "utf8"), defined);
  const hit = Object.fromEntries(RULES.filter((k) => r[k] > 0).map((k) => [k, r[k]]));
  if (Object.keys(hit).length) out[relative(repoRoot, p)] = hit;
}
writeFileSync(resolve(__dirname, "coherence.baseline.json"), JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 2) + "\n");
console.log("archivos con excepciones:", Object.keys(out).length);
