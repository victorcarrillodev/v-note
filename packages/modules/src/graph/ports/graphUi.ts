import type { GraphData, GraphOptions } from "@vnote/modules/content";

/** Lo que la UI del grafo necesita del espacio de trabajo; el controlador del espacio la cumple. */
export type GraphUiPort = { buildGraph(opts?: GraphOptions): Promise<GraphData> };
