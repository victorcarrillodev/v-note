import { describe, expect, it } from "vitest";
import { chooseCompute, createRemoteCharts, serveCharts } from "./chartWorker";
import { buildDataset } from "../domain/dataset";
import { newSpec } from "../domain/spec";

const big = () => ({ ...newSpec("line", { columns: ["c", "v"], rows: Array.from({ length: 1500 }, (_, i) => [`c${i}`, i]) }), mapping: { x: 0, y: [1] } });

describe("worker de gráficas (T-071)", () => {
  it("el cliente remoto da el mismo resultado que el cálculo directo, también con respuestas fuera de orden", async () => {
    const { port1, port2 } = new MessageChannel();
    serveCharts(port2 as never);
    const remote = createRemoteCharts(port1 as never);
    const [a, b] = await Promise.all([remote(big()), remote(newSpec("pie"))]);
    expect(a).toEqual(buildDataset(big()));
    expect(b).toEqual(buildDataset(newSpec("pie")));
    port1.close(); port2.close();
  });
  it("usa el worker solo con más de 1 000 filas y recurre al hilo actual si falla", async () => {
    let calls = 0;
    const remote = (): Promise<never> => { calls++; return Promise.reject(new Error("x")); };
    const compute = chooseCompute(remote as never);
    await compute(newSpec("column"));
    expect(calls).toBe(0);
    expect(await compute(big())).toEqual(buildDataset(big()));
    expect(calls).toBe(1);
  });
});
