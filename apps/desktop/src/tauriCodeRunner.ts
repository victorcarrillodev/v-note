import type { RunnerApi, RunnableLanguage, RunResult, RunCallOptions } from "@vnote/modules/shell/ui";

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
/** Respuesta de `run_native` (struct `Outcome` de apps/desktop/src-tauri/crates/vnote-runner/src/lib.rs). */
type Outcome = {
  ok: boolean;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  timed_out: boolean;
  cancelled: boolean;
  truncated: boolean;
  /** Herramienta que falta en el equipo (p. ej. `go`). */
  missing_tool: string | null;
  ms: number;
};

/** Lenguajes que Rust ejecuta con las herramientas instaladas en el equipo. Deben coincidir con `recipe()` en vnote-runner/src/lib.rs. */
const NATIVE: readonly string[] = ["bash", "rust", "go", "java", "cpp", "php"];
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_OUTPUT = 100_000;

/**
 * Ejecutor de la app de escritorio: JavaScript y Python siguen en el navegador (Worker aislado);
 * Bash, Rust, Go, Java, C++ y PHP los corre Rust con las herramientas locales (`run_native`).
 */
export class TauriCodeRunner implements RunnerApi {
  /** Parte de un valor al azar: dos ventanas o una recarga no reutilizan identificadores (Rust los usa para detener ejecuciones). */
  private seq = Math.floor(Math.random() * 1_000_000_000);
  constructor(private invoke: Invoke, private browser: (RunnerApi & { dispose?: () => void }) | null) {}

  supports(lang: string): boolean {
    if (NATIVE.includes(lang)) return true;
    if (!this.browser) return false;
    return this.browser.supports ? this.browser.supports(lang) : lang === "javascript" || lang === "python";
  }

  dispose(): void { this.browser?.dispose?.(); }

  async run(lang: RunnableLanguage, code: string, opts: RunCallOptions = {}): Promise<RunResult> {
    if (!NATIVE.includes(lang)) {
      if (!this.browser) return { ok: false, stdout: "", stderr: "", ms: 0, errorKey: "start", error: "No hay ejecutor para este lenguaje" };
      return this.browser.run(lang, code, opts);
    }
    const id = ++this.seq;
    const limitMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (opts.signal?.aborted) return { ok: false, stdout: "", stderr: "", ms: 0, cancelled: true };
    const stop = () => void this.invoke("run_native_cancel", { id }).catch(() => {});
    opts.signal?.addEventListener("abort", stop, { once: true });
    try {
      const o = (await this.invoke("run_native", { id, lang, code, timeoutMs: limitMs, maxOutput: opts.maxOutputChars ?? DEFAULT_MAX_OUTPUT, ...(opts.stdin !== undefined ? { stdin: opts.stdin } : {}) })) as Outcome;
      const r: RunResult = { ok: o.ok, stdout: o.stdout, stderr: o.stderr, ms: o.ms };
      if (o.exit_code !== null) r.exitCode = o.exit_code;
      if (o.timed_out) { r.timedOut = true; r.limitMs = limitMs; }
      if (o.cancelled) r.cancelled = true;
      if (o.truncated) r.truncated = true;
      if (o.missing_tool) { r.errorKey = "missingTool"; r.error = o.missing_tool; }
      return r;
    } catch (e) {
      return { ok: false, stdout: "", stderr: "", ms: 0, errorKey: "start", error: e instanceof Error ? e.message : String(e) };
    } finally {
      opts.signal?.removeEventListener("abort", stop);
    }
  }
}
