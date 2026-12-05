// Regenera `looseValues.baseline.json` con el estado actual (uso: `bun packages/modules/src/workbench/ui/design/build-baseline.ts`). Solo debe ejecutarse para REDUCIRLO.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { repoRoot, uiSourceFiles } from "@vnote/shared/testing";
import { scanSource } from "./looseValues";

const root = repoRoot;
const out: Record<string, number> = {};
for (const p of uiSourceFiles(/\.tsx?$/, { skipDesign: true })) { const n = scanSource(readFileSync(p, "utf8")); if (n > 0) out[relative(root, p)] = n; }
writeFileSync(resolve(__dirname, "looseValues.baseline.json"), JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 2) + "\n");
console.log("archivos con excepciones:", Object.keys(out).length, "valores:", Object.values(out).reduce((a, b) => a + b, 0));
