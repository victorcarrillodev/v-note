import initSqlJs from "sql.js";
import { createOutput } from "./outputLimit";
import type { RunOptions, RunResult } from "./types";

const DEFAULT_MAX = 20_000;
/** Filas que se guardan por consulta: lo demás se descarta y se avisa (una consulta recursiva puede devolver millones). */
const MAX_ROWS = 1_000;
type Locate = (file: string) => string;

/** Tabla de texto alineada: encabezado, separador y filas. */
function table(columns: string[], values: unknown[][]): string {
  const cell = (v: unknown) => (v === null ? "NULL" : v instanceof Uint8Array ? `<${v.length} bytes>` : String(v));
  const rows = values.map((r) => r.map(cell));
  const widths = columns.map((c, i) => rows.reduce((w, r) => Math.max(w, (r[i] ?? "").length), c.length));
  const line = (r: string[]) => r.map((c, i) => c.padEnd(widths[i]!)).join(" | ").trimEnd();
  return [line(columns), widths.map((w) => "-".repeat(w)).join("-+-"), ...rows.map(line)].join("\n");
}

/**
 * SQL con SQLite en WebAssembly sobre una base NUEVA en memoria por ejecución: no ve ni toca los datos de la persona.
 * El .wasm se pasa ya descargado (`binary`) o por su ruta (`locate`); en el Worker se descarga al arrancar, antes de que el bloqueo de red lo impida.
 */
export async function runSql(code: string, opts: RunOptions = {}, wasm?: { locate?: Locate; binary?: ArrayBuffer | Promise<ArrayBuffer> }): Promise<RunResult> {
  const started = Date.now();
  const output = createOutput(opts.maxOutputChars ?? DEFAULT_MAX);
  const finish = (r: Partial<RunResult> & { ok: boolean }): RunResult => ({ stdout: output.stdout(), stderr: output.stderr(), ...(output.truncated() ? { truncated: true } : {}), ...r, ms: Date.now() - started });
  const binary = await wasm?.binary;
  const SQL = await initSqlJs({ ...(wasm?.locate ? { locateFile: wasm.locate } : {}), ...(binary ? { wasmBinary: binary } : {}) });
  const db = new SQL.Database();
  try {
    let shown = false;
    let capped = false;
    for (const stmt of db.iterateStatements(code)) {
      const columns = stmt.getColumnNames();
      const values: unknown[][] = [];
      if (columns.length === 0) stmt.step();
      else while (stmt.step()) { if (values.length >= MAX_ROWS) { capped = true; break; } values.push(stmt.get()); }
      stmt.free();
      if (columns.length === 0) continue;
      shown = true;
      const n = values.length;
      if (!output.write("out", `${table(columns, values)}\n(${n} ${n === 1 ? "fila" : "filas"})\n\n`) || capped) break;
    }
    if (!shown) output.write("out", "OK\n");
    if (capped) return finish({ ok: true, truncated: true });
    return finish({ ok: true });
  } catch (e) {
    return finish({ ok: false, error: e instanceof Error ? e.message : String(e) });
  } finally {
    db.close();
  }
}
