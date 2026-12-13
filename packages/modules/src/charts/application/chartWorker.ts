import { buildDataset, type Dataset } from "../domain/dataset";
import type { ChartSpec } from "../domain/spec";

/** Cálculo de datos fuera del hilo de la interfaz para más de 1 000 filas (RF-9.4). Mismo patrón que el worker del corrector. */
export const WORKER_ROW_THRESHOLD = 1000;
export interface PortLike { postMessage(m: unknown): void; onmessage: ((e: MessageEvent) => void) | null }
type Reply = { id: number; ok: true; value: Dataset } | { id: number; ok: false; error: string };

export function serveCharts(port: PortLike): void {
  port.onmessage = ({ data }) => {
    const { id, spec } = data as { id: number; spec: ChartSpec };
    try { port.postMessage({ id, ok: true, value: buildDataset(spec) } satisfies Reply); }
    catch (e) { port.postMessage({ id, ok: false, error: e instanceof Error ? e.message : String(e) } satisfies Reply); }
  };
}

export type ComputeDataset = (spec: ChartSpec) => Promise<Dataset>;

export function createRemoteCharts(port: PortLike): ComputeDataset {
  let next = 0;
  const pending = new Map<number, { resolve: (d: Dataset) => void; reject: (e: Error) => void }>();
  port.onmessage = ({ data }) => {
    const r = data as Reply;
    const p = pending.get(r.id);
    if (!p) return;
    pending.delete(r.id);
    if (r.ok) p.resolve(r.value); else p.reject(new Error(r.error));
  };
  return (spec) => new Promise((resolve, reject) => { const id = next++; pending.set(id, { resolve, reject }); port.postMessage({ id, spec }); });
}

/** Elige hilo: el worker (si hay) para tablas grandes; el hilo actual para las pequeñas. */
export function chooseCompute(remote: ComputeDataset | undefined): ComputeDataset {
  return (spec) => (remote && spec.table.rows.length > WORKER_ROW_THRESHOLD ? remote(spec).catch(() => buildDataset(spec)) : Promise.resolve(buildDataset(spec)));
}
