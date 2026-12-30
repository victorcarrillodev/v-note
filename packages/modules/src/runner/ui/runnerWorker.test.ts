// Spec 018 §4 (RF-38 y RF-52): el Worker completo, con sus motores en cualquier orden. Python cierra la red al cargarse.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import type { RunMessage, RunnableLanguage, RunResult } from "./types";

type Scope = { fetch?: unknown; XMLHttpRequest?: unknown; onmessage?: (e: { data: unknown }) => Promise<void> };
let scope: Scope;
let loads: string[];
/** Lo que ve el código de Python en el momento de ejecutarse. */
let seen: unknown[];
let quickJsDown: boolean;
/** La biblioteca recuerda su carga, también si falla. */
let quickJs: Promise<unknown> | null;

// En Node, Emscripten lee del disco: aquí se exige la red del Worker, como en el navegador.
vi.mock("quickjs-emscripten", async (original) => {
  const real = await original<typeof import("quickjs-emscripten")>();
  const load = async () => {
    loads.push("quickjs");
    if (quickJsDown) throw new Error("sin QuickJS");
    if (!scope.XMLHttpRequest) throw new Error("Aborted(TypeError: XMLHttpRequest is not a constructor)");
    return real.getQuickJS();
  };
  return { ...real, getQuickJS: () => (quickJs ??= load()) };
});
vi.mock("sql.js/dist/sql-wasm.wasm?url", () => ({ default: "/sql-wasm.wasm" }));
vi.mock("pyodide", () => ({
  loadPyodide: async () => {
    loads.push("python");
    const dict = Object.assign(() => ({ destroy() {} }), { destroy() {} });
    return {
      globals: { get: () => dict },
      runPython: (code: string) => { if (!code.startsWith("import sys") && !code.includes("_vnote_builtins")) seen.push(scope.fetch, scope.XMLHttpRequest); },
      setStdout() {}, setStderr() {}, setStdin() {},
    };
  },
}));

beforeEach(async () => {
  loads = []; seen = []; quickJsDown = false; quickJs = null;
  const fetchFile = async () => { loads.push("sqlite"); return new Response(new Uint8Array(await readFile(createRequire(import.meta.url).resolve("sql.js/dist/sql-wasm.wasm")))); };
  scope = { fetch: fetchFile, XMLHttpRequest: class {}, location: { origin: "http://localhost" }, navigator: {} } as Scope;
  vi.stubGlobal("self", scope);
  vi.stubGlobal("fetch", (...args: unknown[]) => (scope.fetch as (...a: unknown[]) => unknown)(...args)); // en el Worker, `fetch` es el de `self`
  vi.resetModules();
  await import("./runner.worker");
});
afterEach(() => { vi.unstubAllGlobals(); });

async function run(lang: RunnableLanguage): Promise<RunResult> {
  const code = { python: "print(1)", javascript: "console.log(6 * 7)", typescript: "const n: number = 42; console.log(n)", sql: "SELECT 42 AS n;" }[lang as "python"];
  const sent: RunMessage[] = [];
  Object.assign(scope, { postMessage: (m: RunMessage) => sent.push(m) });
  await scope.onmessage!({ data: { id: 1, lang, code, opts: {} } });
  return (sent.at(-1) as { result: RunResult }).result;
}

const ENGINES = ["python", "javascript", "typescript", "sql"] as const;
const orders = (list: readonly RunnableLanguage[]): RunnableLanguage[][] => (list.length ? list.flatMap((x) => orders(list.filter((y) => y !== x)).map((o) => [x, ...o])) : [[]]);

describe("Worker de ejecución", () => {
  it.each(orders(ENGINES).map((o) => [o.join(" → "), o] as const))("%s", async (_name, order) => {
    for (const lang of order) {
      const r = await run(lang);
      expect(r, `${lang}: ${r.error}`).toMatchObject({ ok: true });
      if (lang !== "python") expect(r.stdout).toContain("42");
    }
  });

  it("Python nunca se ejecuta con la red abierta, y sigue cerrada después de usar los demás motores", async () => {
    for (const lang of ["python", "javascript", "sql", "python"] as const) await run(lang);
    expect(seen).toEqual([undefined, undefined, undefined, undefined]);
    expect([scope.fetch, scope.XMLHttpRequest]).toEqual([undefined, undefined]);
  });

  it("solo descarga lo que se usa: JavaScript no trae SQLite ni Python, y al arrancar no trae nada", async () => {
    expect(loads).toEqual([]);
    await run("javascript");
    expect(loads).toEqual(["quickjs"]);
  });

  it("si otro motor no se puede descargar, Python funciona igual y con la red cerrada", async () => {
    quickJsDown = true;
    expect((await run("python")).ok).toBe(true);
    expect(seen).toEqual([undefined, undefined]);
    expect((await run("javascript")).error).toContain("sin QuickJS");
  });
});
