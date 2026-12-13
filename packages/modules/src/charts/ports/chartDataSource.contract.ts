import { describe, expect, it } from "vitest";
import type { ChartDataSource } from "./chartDataSource";

/** Contrato del puerto `ChartDataSource`: lo cumple cualquier adaptador (falso o real). `seed` prepara una base con una fila. */
export function chartDataSourceContract(make: () => Promise<{ source: ChartDataSource; databaseId: string; mutate: () => Promise<void> }>): void {
  describe("contrato ChartDataSource", () => {
    it("lista las bases con id y nombre", async () => {
      const { source, databaseId } = await make();
      const all = await source.list();
      expect(all.find((d) => d.id === databaseId)?.name).toEqual(expect.any(String));
    });
    it("carga propiedades y filas; una base inexistente da null", async () => {
      const { source, databaseId } = await make();
      const d = await source.load(databaseId);
      expect(d?.properties.length).toBeGreaterThan(0);
      expect(d?.rows.length).toBeGreaterThan(0);
      expect(await source.load("no-existe")).toBeNull();
    });
    it("avisa al suscriptor cuando los datos cambian y deja de avisar al cancelar", async () => {
      const { source, mutate } = await make();
      if (!source.subscribe) return;
      let n = 0;
      const off = source.subscribe(() => { n++; });
      await mutate();
      expect(n).toBeGreaterThan(0);
      off();
      const before = n;
      await mutate();
      expect(n).toBe(before);
    });
  });
}
