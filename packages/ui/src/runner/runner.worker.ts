/// <reference lib="webworker" />
import { runJs } from "./jsEngine";
import { runTs } from "./tsEngine";
import { runSql } from "./sqlEngine";
import sqlWasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { createPythonEngine, lockdownGlobals } from "./pythonEngine";
import type { RunMessage, RunRequest } from "./types";

/** Carpeta con los archivos de Pyodide, empaquetados con la aplicación (sin red). */
const PYODIDE_URL = new URL(`${(import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL}pyodide/`, self.location.origin).href;

const python = createPythonEngine(async () => {
  const { loadPyodide } = await import("pyodide");
  const py = await loadPyodide({ indexURL: PYODIDE_URL });
  // Con el intérprete ya cargado, el código de la persona no debe poder usar red ni almacenamiento (Python alcanza el ámbito con `import js`).
  lockdownGlobals(self as unknown as Record<string, unknown>);
  return py as never;
});

/** SQLite (WebAssembly) se descarga al arrancar el Worker: el bloqueo de red que se aplica al cargar Python ya no deja a sql.js pedirlo después. */
const sqlWasm: Promise<ArrayBuffer> = fetch(sqlWasmUrl).then((r) => {
  if (!r.ok) throw new Error(`No se pudo cargar SQLite (${r.status})`);
  return r.arrayBuffer();
});
sqlWasm.catch(() => {});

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
      post({ id, result: await runSql(code, opts, { binary: sqlWasm }) });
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
