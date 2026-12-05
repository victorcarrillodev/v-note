// T-8 (prueba primero): el ejecutor de escritorio manda los lenguajes nativos a Rust y deja JavaScript y Python al navegador.
import { describe, it, expect, vi } from "vitest";
import { TauriCodeRunner } from "./tauriCodeRunner";

const browserResult = { ok: true, stdout: "del-navegador", stderr: "", ms: 1 };
const browser = () => ({ run: vi.fn(async () => browserResult), supports: (l: string) => l === "javascript" || l === "python", dispose: vi.fn() });
const outcome = (o: Record<string, unknown> = {}) => ({ ok: true, stdout: "", stderr: "", exit_code: 0, timed_out: false, cancelled: false, truncated: false, missing_tool: null, ms: 5, ...o });

describe("TauriCodeRunner (T-8)", () => {
  it("admite JavaScript y Python (navegador) y los lenguajes nativos, y nada más", () => {
    const r = new TauriCodeRunner(vi.fn(), browser());
    for (const l of ["javascript", "python", "bash", "rust", "go", "java", "cpp", "php"]) expect(r.supports(l), l).toBe(true);
    for (const l of ["json", "text", "cobol"]) expect(r.supports(l), l).toBe(false);
  });
  it("JavaScript y Python van al navegador, sin llamar a Rust", async () => {
    const b = browser(); const invoke = vi.fn();
    const res = await new TauriCodeRunner(invoke, b).run("python", "print(1)");
    expect(res.stdout).toBe("del-navegador");
    expect(invoke).not.toHaveBeenCalled();
  });
  it("un lenguaje nativo llama a run_native con tiempo y tope, y devuelve su salida", async () => {
    const invoke = vi.fn(async () => outcome({ stdout: "42\n" }));
    const res = await new TauriCodeRunner(invoke, browser()).run("rust", "fn main(){}", { timeoutMs: 5000, maxOutputChars: 2000 });
    expect(invoke).toHaveBeenCalledWith("run_native", { id: expect.any(Number), lang: "rust", code: "fn main(){}", timeoutMs: 5000, maxOutput: 2000 });
    expect(res).toMatchObject({ ok: true, stdout: "42\n", ms: 5 });
  });
  it("traduce el código de salida, el tiempo agotado, lo truncado y la herramienta que falta", async () => {
    const run = (o: Record<string, unknown>) => new TauriCodeRunner(vi.fn(async () => outcome(o)), browser()).run("bash", "x", { timeoutMs: 3000 });
    expect(await run({ ok: false, exit_code: 3, stderr: "e" })).toMatchObject({ ok: false, exitCode: 3, stderr: "e" });
    expect(await run({ ok: false, timed_out: true, exit_code: null })).toMatchObject({ timedOut: true, limitMs: 3000 });
    expect(await run({ ok: false, truncated: true })).toMatchObject({ truncated: true });
    expect(await run({ ok: false, missing_tool: "go", exit_code: null })).toMatchObject({ ok: false, errorKey: "missingTool", error: "go" });
  });
  it("detener la ejecución avisa a Rust con el mismo identificador", async () => {
    let id = -1; let release!: (v: unknown) => void;
    const invoke = vi.fn((cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "run_native") { id = args!.id as number; return new Promise((res) => { release = res; }); }
      return Promise.resolve(undefined);
    });
    const ac = new AbortController();
    const p = new TauriCodeRunner(invoke, browser()).run("bash", "sleep 9", { signal: ac.signal });
    await Promise.resolve();
    ac.abort();
    expect(invoke).toHaveBeenCalledWith("run_native_cancel", { id });
    release(outcome({ ok: false, cancelled: true, exit_code: null }));
    expect(await p).toMatchObject({ ok: false, cancelled: true });
  });
  it("si Rust falla, el error llega como fallo de arranque y no se lanza", async () => {
    const res = await new TauriCodeRunner(vi.fn(async () => { throw new Error("ipc roto"); }), browser()).run("php", "x");
    expect(res).toMatchObject({ ok: false, errorKey: "start", error: "ipc roto" });
  });
  it("sin ejecutor de navegador, JavaScript no se admite pero los nativos sí", () => {
    const r = new TauriCodeRunner(vi.fn(), null);
    expect(r.supports("javascript")).toBe(false);
    expect(r.supports("rust")).toBe(true);
  });
});

describe("cobertura de lenguajes (T-11)", () => {
  it("en escritorio TODOS los lenguajes del selector se pueden ejecutar, salvo «Texto»", async () => {
    // Solo los dos módulos necesarios: importar todo `@vnote/modules/workbench/ui` tarda demasiado para una prueba unitaria.
    const { ComposedRunner } = await import("../../../packages/modules/src/workbench/ui/runner/composedRunner");
    const { CODE_LANGUAGES } = await import("../../../packages/modules/src/workbench/ui/editor/code/languages");
    const { CodeRunner } = await import("../../../packages/modules/src/workbench/ui/runner/codeRunner");
    // El anfitrión REAL del Worker (sin crear ningún Worker): si su soporte cambia, esta prueba lo nota.
    const worker = new CodeRunner(() => { throw new Error("no se usa"); });
    const runner = new TauriCodeRunner(vi.fn(), new ComposedRunner(worker));
    const sinEjecutar = CODE_LANGUAGES.map((l) => l.value).filter((v) => v !== "text" && !runner.supports(v));
    expect(sinEjecutar).toEqual([]);
    expect(runner.supports("text")).toBe(false);
  });

  it("dos instancias (ventanas o recargas) no reutilizan identificadores de ejecución", async () => {
    const ids: number[] = [];
    const invoke = vi.fn(async (cmd: string, args?: Record<string, unknown>) => { if (cmd === "run_native") ids.push(args!.id as number); return outcome(); });
    await new TauriCodeRunner(invoke, browser()).run("bash", "x");
    await new TauriCodeRunner(invoke, browser()).run("bash", "x");
    expect(new Set(ids).size).toBe(2);
  });
});
