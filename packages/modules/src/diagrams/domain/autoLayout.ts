// Auto-layout jerárquico en TypeScript puro (Spec 017, T-010).
// Soporta grafos desconectados, ciclos, dirección TB/LR y ajuste de contenedores (`shape: "container"`).

export interface LayoutNode {
  id: string;
  shape: string;
  x: number;
  y: number;
  w: number;
  h: number;
  parentId?: string;
}

export interface LayoutEdge {
  id: string;
  from: { node: string; anchor: string } | { x: number; y: number };
  to: { node: string; anchor: string } | { x: number; y: number };
  waypoints?: unknown[];
  curvature?: number;
  points?: unknown[];
}

export interface LayoutOptions {
  direction?: "TB" | "LR";
  layerGap?: number;
  nodeGap?: number;
  containerPad?: number;
}

const isNodeRef = (e: { node: string; anchor: string } | { x: number; y: number }): e is { node: string; anchor: string } =>
  "node" in e;

/** Ordena los nodos en capas evitando ciclos y solapamientos, y reajusta contenedores. */
export function autoLayoutDiagram<D extends { nodes: LayoutNode[]; edges: LayoutEdge[] }>(
  diagram: D,
  opts: LayoutOptions = {},
): D {
  const direction = opts.direction ?? "TB";
  const layerGap = opts.layerGap ?? 80;
  const nodeGap = opts.nodeGap ?? 48;
  const pad = opts.containerPad ?? 28;

  const contentNodes = diagram.nodes.filter((n) => n.shape !== "container");
  if (contentNodes.length === 0) return diagram;

  const ids = new Set(contentNodes.map((n) => n.id));
  const out = new Map<string, string[]>();
  const inc = new Map<string, string[]>();
  for (const n of contentNodes) {
    out.set(n.id, []);
    inc.set(n.id, []);
  }
  for (const e of diagram.edges) {
    if (!isNodeRef(e.from) || !isNodeRef(e.to)) continue;
    const u = e.from.node;
    const v = e.to.node;
    if (!ids.has(u) || !ids.has(v) || u === v) continue;
    out.get(u)!.push(v);
    inc.get(v)!.push(u);
  }

  // Asignación de rangos (Kahn tolerante a ciclos).
  const indeg = new Map<string, number>();
  for (const n of contentNodes) indeg.set(n.id, inc.get(n.id)!.length);
  const rank = new Map<string, number>();
  const queue: string[] = [];
  for (const n of contentNodes) {
    if (indeg.get(n.id) === 0) {
      rank.set(n.id, 0);
      queue.push(n.id);
    }
  }
  const visited = new Set<string>();
  while (visited.size < contentNodes.length) {
    if (queue.length === 0) {
      const next = contentNodes.find((n) => !visited.has(n.id))!;
      rank.set(next.id, rank.get(next.id) ?? 0);
      queue.push(next.id);
    }
    const u = queue.shift()!;
    if (visited.has(u)) continue;
    visited.add(u);
    const ru = rank.get(u) ?? 0;
    for (const v of out.get(u)!) {
      if (visited.has(v)) continue;
      rank.set(v, Math.max(rank.get(v) ?? 0, ru + 1));
      const d = (indeg.get(v) ?? 1) - 1;
      indeg.set(v, d);
      if (d <= 0) queue.push(v);
    }
  }

  const layers = new Map<number, LayoutNode[]>();
  for (const n of contentNodes) {
    const r = rank.get(n.id) ?? 0;
    const list = layers.get(r) ?? [];
    list.push(n);
    layers.set(r, list);
  }

  const maxRank = Math.max(...layers.keys());
  // Orden inicial y pasada baricéntrica para reducir cruces.
  const orderIndex = new Map<string, number>();
  const refreshIndex = (r: number) => {
    (layers.get(r) ?? []).forEach((n, i) => orderIndex.set(n.id, i));
  };
  for (let r = 0; r <= maxRank; r++) refreshIndex(r);
  for (let r = 1; r <= maxRank; r++) {
    const list = layers.get(r);
    if (!list) continue;
    list.sort((a, b) => {
      const pa = inc.get(a.id)!.filter((p) => (rank.get(p) ?? 0) < r);
      const pb = inc.get(b.id)!.filter((p) => (rank.get(p) ?? 0) < r);
      const ba = pa.length ? pa.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / pa.length : orderIndex.get(a.id) ?? 0;
      const bb = pb.length ? pb.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / pb.length : orderIndex.get(b.id) ?? 0;
      return ba - bb;
    });
    refreshIndex(r);
  }

  const layerSize = (list: LayoutNode[]) =>
    list.reduce((s, n) => s + (direction === "TB" ? n.w : n.h), 0) + Math.max(0, list.length - 1) * nodeGap;
  const maxSpan = Math.max(...[...layers.values()].map(layerSize));

  const coords = new Map<string, { x: number; y: number }>();
  let primaryCursor = 0;
  for (let r = 0; r <= maxRank; r++) {
    const list = layers.get(r);
    if (!list || list.length === 0) continue;
    const thickness = Math.max(...list.map((n) => (direction === "TB" ? n.h : n.w)));
    const span = layerSize(list);
    let secondaryCursor = (maxSpan - span) / 2;
    for (const n of list) {
      if (direction === "TB") {
        coords.set(n.id, {
          x: Math.round(secondaryCursor),
          y: Math.round(primaryCursor + (thickness - n.h) / 2),
        });
        secondaryCursor += n.w + nodeGap;
      } else {
        coords.set(n.id, {
          x: Math.round(primaryCursor + (thickness - n.w) / 2),
          y: Math.round(secondaryCursor),
        });
        secondaryCursor += n.h + nodeGap;
      }
    }
    primaryCursor += thickness + layerGap;
  }

  const placedNodes = diagram.nodes.map((n) => {
    const p = coords.get(n.id);
    return p ? { ...n, x: p.x, y: p.y } : n;
  });

  // Ajustar contenedores alrededor de sus nodos hijos explícitos.
  const finalNodes = placedNodes.map((n) => {
    if (n.shape !== "container") return n;
    const children = placedNodes.filter((c) => c.parentId === n.id);
    if (children.length === 0) return n;
    const minX = Math.min(...children.map((c) => c.x)) - pad;
    const minY = Math.min(...children.map((c) => c.y)) - pad - 20;
    const maxX = Math.max(...children.map((c) => c.x + c.w)) + pad;
    const maxY = Math.max(...children.map((c) => c.y + c.h)) + pad;
    return { ...n, x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  });

  const finalEdges = diagram.edges.map((e) => {
    if (!isNodeRef(e.from) || !isNodeRef(e.to)) return e;
    const rf = rank.get(e.from.node) ?? 0;
    const rt = rank.get(e.to.node) ?? 0;
    // Los ajustes manuales del trazado dejan de tener sentido tras reordenar.
    const { waypoints: _w, curvature: _c, points: _p, ...rest } = e;
    if (direction === "TB") {
      return {
        ...rest,
        from: { ...e.from, anchor: rf <= rt ? "s" : "n" },
        to: { ...e.to, anchor: rf <= rt ? "n" : "s" },
      };
    }
    return {
      ...rest,
      from: { ...e.from, anchor: rf <= rt ? "e" : "w" },
      to: { ...e.to, anchor: rf <= rt ? "w" : "e" },
    };
  });

  return { ...diagram, nodes: finalNodes, edges: finalEdges };
}
