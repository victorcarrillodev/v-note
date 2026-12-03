// T-9 (prueba primero): SQL se ejecuta con SQLite en WebAssembly sobre una base nueva en memoria, sin tocar los datos de la persona.
import { describe, it, expect } from "vitest";
import { runSql } from "./sqlEngine";

describe("runSql", () => {
  it("varias sentencias: muestra el resultado de las consultas como tabla", async () => {
    const r = await runSql("CREATE TABLE t(id INTEGER, nombre TEXT);\nINSERT INTO t VALUES (1,'Ana'),(2,'Luis');\nSELECT id, nombre FROM t ORDER BY id;");
    expect(r.ok).toBe(true);
    expect(r.stdout).toContain("id");
    expect(r.stdout).toContain("nombre");
    expect(r.stdout).toContain("Ana");
    expect(r.stdout).toContain("Luis");
    expect(r.stdout).toMatch(/2 filas/);
  });
  it("sin consultas confirma que se ejecutó", async () => {
    const r = await runSql("CREATE TABLE x(a);");
    expect(r.ok).toBe(true);
    expect(r.stdout.trim()).not.toBe("");
  });
  it("un error de SQL lo explica y no deja ok", async () => {
    const r = await runSql("SELECT * FROM no_existe;");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no_existe/);
  });
  it("cada ejecución parte de una base vacía", async () => {
    await runSql("CREATE TABLE persistente(a);");
    const r = await runSql("SELECT name FROM sqlite_master WHERE name='persistente';");
    expect(r.stdout).toMatch(/0 filas/);
  });
  it("respeta el tope de salida", async () => {
    const r = await runSql("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 5000) SELECT i FROM n;", { maxOutputChars: 500 });
    expect(r.truncated).toBe(true);
    expect(r.stdout.length).toBeLessThanOrEqual(600);
  });
  it("no acumula millones de filas: corta pronto y avisa", async () => {
    const t0 = Date.now();
    const r = await runSql("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 50000000) SELECT i FROM n;", { maxOutputChars: 1_000_000 });
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(r.ok).toBe(true);
    expect(r.truncated).toBe(true);
  });
  it("exactamente 1000 filas no es truncado; 1001 sí", async () => {
    const q = (n: number) => `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < ${n}) SELECT i FROM n;`;
    const exact = await runSql(q(1000), { maxOutputChars: 1_000_000 });
    expect(exact.truncated).toBeUndefined();
    expect(exact.stdout).toMatch(/1000 filas/);
    const over = await runSql(q(1001), { maxOutputChars: 1_000_000 });
    expect(over.truncated).toBe(true);
  });
});
