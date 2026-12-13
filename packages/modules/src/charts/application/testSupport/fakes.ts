import type { Property, QueryRow } from "@vnote/modules/content";
import type { ChartDataSource } from "../../ports/chartDataSource";

export const fakeProps = [
  { id: "t", databaseId: "d1", name: "Tipo", type: "select", position: "a", config: {} },
  { id: "m", databaseId: "d1", name: "Monto", type: "number", position: "b", config: {} },
  { id: "f", databaseId: "d1", name: "Fecha", type: "date", position: "c", config: {} },
] as unknown as Property[];

export const fakeRows = (): QueryRow[] => [
  { pageId: "r1", title: "Uno", position: "a", values: { t: "A", m: 10, f: { start: "2024-01-01" } } },
  { pageId: "r2", title: "Dos", position: "b", values: { t: "A", m: 30, f: { start: "2024-02-01" } } },
  { pageId: "r3", title: "Tres", position: "c", values: { t: "B", m: 5, f: null } },
] as QueryRow[];

/** Fuente en memoria para pruebas; `state` se puede mutar y `notify()` avisa a los suscriptores. */
export function fakeChartSource(initial: { props?: Property[]; rows?: QueryRow[] } = {}) {
  const state = { props: initial.props ?? fakeProps, rows: initial.rows ?? fakeRows(), exists: true };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const source: ChartDataSource = {
    list: async () => (state.exists ? [{ id: "d1", name: "Gastos" }] : []),
    load: async (id) => (state.exists && id === "d1" ? { properties: state.props, rows: state.rows } : null),
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
  return { source, state, notify };
}
