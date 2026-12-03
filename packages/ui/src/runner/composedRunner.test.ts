// T-10 (prueba primero): un solo ejecutor para el bloque: lo que corre el Worker, más los lenguajes de datos y marcado.
import { describe, it, expect, vi } from "vitest";
import { ComposedRunner } from "./composedRunner";

const worker = () => ({ run: vi.fn(async () => ({ ok: true, stdout: "del-worker", stderr: "", ms: 1 })), supports: (l: string) => ["javascript", "typescript", "python", "sql"].includes(l), dispose: vi.fn() });

describe("ComposedRunner", () => {
  it("admite los del Worker y los de vista previa, y nada más", () => {
    const r = new ComposedRunner(worker());
    for (const l of ["javascript", "typescript", "python", "sql", "json", "yaml", "xml", "html", "markdown", "css"]) expect(r.supports(l), l).toBe(true);
    for (const l of ["rust", "text", "cobol"]) expect(r.supports(l), l).toBe(false);
  });
  it("los lenguajes de datos no llegan al Worker", async () => {
    const w = worker();
    const res = await new ComposedRunner(w).run("json", '{"a":1}');
    expect(res.ok).toBe(true);
    expect(res.stdout).toContain('"a": 1');
    expect(w.run).not.toHaveBeenCalled();
  });
  it("los programas sí van al Worker y dispose lo libera", async () => {
    const w = worker();
    const r = new ComposedRunner(w);
    expect((await r.run("python", "1")).stdout).toBe("del-worker");
    r.dispose();
    expect(w.dispose).toHaveBeenCalled();
  });
});
