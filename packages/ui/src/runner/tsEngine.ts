import { transform } from "sucrase";
import { runJs } from "./jsEngine";
import type { RunOptions, RunResult } from "./types";

/** TypeScript: se le quitan los tipos con Sucrase (sin comprobarlos) y corre en el mismo intérprete aislado que JavaScript. */
export async function runTs(code: string, opts: RunOptions = {}): Promise<RunResult> {
  let js: string;
  try {
    js = transform(code, { transforms: ["typescript"] }).code;
  } catch (e) {
    return { ok: false, stdout: "", stderr: "", ms: 0, error: e instanceof Error ? e.message : String(e) };
  }
  return runJs(js, opts);
}
