/// <reference lib="webworker" />
import { getQuickJS } from "quickjs-emscripten";
import { runJs } from "./jsEngine";
import { runTs } from "./tsEngine";
import { runSql } from "./sqlEngine";
import sqlWasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { createPythonEngine, lockdownGlobals } from "./pythonEngine";
import type { RunMessage, RunRequest } from "./types";

/** Carpeta con los archivos de Pyodide, empaquetados con la aplicación (sin red). */
const PYODIDE_URL = new URL(`${(import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL}pyodide/`, self.location.origin).href;

let sqlWasm: Promise<ArrayBuffer> | null = null;
/** SQLite (WebAssembly), descargado una vez. Un fallo no se recuerda: la siguiente ejecución vuelve a intentarlo. */
const loadSqlWasm = (): Promise<ArrayBuffer> => (sqlWasm ??= fetch(sqlWasmUrl).then((r) => {
  if (!r.ok) throw new Error(`No se pudo cargar SQLite (${r.status})`);
  return r.arrayBuffer();
}).catch((e) => { sqlWasm = null; throw e; }));

const python = createPythonEngine(async () => {
  const { loadPyodide } = await import("pyodide");
  // El bloqueo es definitivo: los demás motores se traen antes, o ya no podrían cargarse en este Worker. Si alguno falla, Python sigue.
  const [py] = await Promise.all([loadPyodide({ indexURL: PYODIDE_URL }), getQuickJS().catch(() => {}), loadSqlWasm().catch(() => {})]);
  // Con el intérprete ya cargado, el código de la persona no debe poder usar red ni almacenamiento (Python alcanza el ámbito con `import js`).
  lockdownGlobals(self as unknown as Record<string, unknown>);
  return py as never;
});

const post = (m: RunMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  const { id, lang, code, opts } = e.data;
  try {
    if (lang === "javascript") {
      post({ id, phase: "running" });
      post({ id, result: await runJs(code, opts) });
      return;
    }
    if (lang === "typescript") {
      post({ id, phase: "running" });
      post({ id, result: await runTs(code, opts) });
      return;
    }
    if (lang === "sql") {
      post({ id, phase: "loading" });
      post({ id, result: await runSql(code, opts, { binary: loadSqlWasm() }) });
      return;
    }
    post({ id, phase: "loading" });
    await python.ready();
    post({ id, phase: "running" });
    post({ id, result: await python.run(code, opts) });
  } catch (err) {
    post({ id, result: { ok: false, stdout: "", stderr: "", ms: 0, error: err instanceof Error ? err.message : String(err) } });
  }
};
