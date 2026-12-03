// T-9 (prueba primero): TypeScript se transpila (se quitan los tipos) y corre en el mismo intérprete aislado que JavaScript.
import { describe, it, expect } from "vitest";
import { runTs } from "./tsEngine";

describe("runTs", () => {
  it("quita interfaces, anotaciones y genéricos y ejecuta", async () => {
    const r = await runTs(`interface P { n: number }\nconst dobla = <T extends number>(x: T): number => x * 2;\nconst p: P = { n: 21 };\nconsole.log(dobla(p.n));`);
    expect(r.ok).toBe(true);
    expect(r.stdout.trim()).toBe("42");
  });
  it("enums, clases con modificadores y aserciones de tipo", async () => {
    const r = await runTs(`enum C { A, B }\nclass K { constructor(private x: number) {} get() { return this.x as number; } }\nconsole.log(C.B, new K(5).get());`);
    expect(r.ok).toBe(true);
    expect(r.stdout.trim()).toBe("1 5");
  });
  it("un error de sintaxis no se ejecuta y dice qué pasó", async () => {
    const r = await runTs("const x: = 1;");
    expect(r.ok).toBe(false);
    expect(r.error ?? "").not.toBe("");
  });
  it("un error en tiempo de ejecución sale como en JavaScript", async () => {
    const r = await runTs("const o: any = undefined; o.x;");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/TypeError/);
  });
});
