// Marcos contenedores / Swimlanes (Spec 017, T-008). TypeScript puro y estructural (sin importar `content`).

export interface GroupableNode {
  id: string;
  shape: string;
  x: number;
  y: number;
  w: number;
  h: number;
  parentId?: string;
}

export interface GroupableDiagram<N extends GroupableNode = GroupableNode> {
  nodes: N[];
}

function centerOf(n: GroupableNode): { x: number; y: number } {
  return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
}

function containsPoint(box: GroupableNode, p: { x: number; y: number }): boolean {
  return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h;
}

function wouldCycle(nodes: readonly GroupableNode[], childId: string, parentId: string): boolean {
  let cur: string | undefined = parentId;
  const seen = new Set<string>();
  while (cur) {
    if (cur === childId || seen.has(cur)) return true;
    seen.add(cur);
    cur = nodes.find((n) => n.id === cur)?.parentId;
  }
  return false;
}

/** Ids de nodos que pertenecen a un contenedor (por `parentId` explícito o cuyo centro cae dentro del rectángulo). */
export function nodesInsideContainer<N extends GroupableNode>(diagram: GroupableDiagram<N>, containerId: string): string[] {
  const container = diagram.nodes.find((n) => n.id === containerId && n.shape === "container");
  if (!container) return [];
  const ids = new Set<string>();
  for (const n of diagram.nodes) {
    if (n.id === containerId) continue;
    if (n.parentId === containerId || (!n.parentId && containsPoint(container, centerOf(n)))) {
      ids.add(n.id);
    }
  }
  // Incluir descendientes de sub-contenedores.
  const queue = [...ids];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const n of diagram.nodes) {
      if (n.parentId === cur && !ids.has(n.id) && n.id !== containerId) {
        ids.add(n.id);
        queue.push(n.id);
      }
    }
  }
  return [...ids];
}

/** Asigna o limpia `parentId` según el contenedor más pequeño que contenga el centro del nodo. */
export function bindNodeToContainingGroup<D extends GroupableDiagram>(diagram: D, nodeId: string): D {
  const node = diagram.nodes.find((n) => n.id === nodeId);
  if (!node) return diagram;
  const c = centerOf(node);
  const candidates = diagram.nodes
    .filter((n) => n.id !== nodeId && n.shape === "container" && containsPoint(n, c) && !wouldCycle(diagram.nodes, nodeId, n.id))
    .sort((a, b) => a.w * a.h - b.w * b.h);
  const nextParent = candidates[0]?.id;
  if (node.parentId === nextParent) return diagram;
  return {
    ...diagram,
    nodes: diagram.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const { parentId: _old, ...rest } = n;
      return nextParent ? { ...rest, parentId: nextParent } : rest;
    }),
  };
}

/** Mueve un nodo a `(x, y)`; si es un `container`, desplaza también sus hijos por el mismo delta. */
export function moveNodeWithChildren<D extends GroupableDiagram>(diagram: D, nodeId: string, x: number, y: number): D {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return diagram;
  const target = diagram.nodes.find((n) => n.id === nodeId);
  if (!target) return diagram;
  const dx = x - target.x;
  const dy = y - target.y;
  if (dx === 0 && dy === 0) return diagram;
  const moveSet = new Set<string>([nodeId]);
  if (target.shape === "container") {
    for (const id of nodesInsideContainer(diagram, nodeId)) moveSet.add(id);
  }
  return {
    ...diagram,
    nodes: diagram.nodes.map((n) => (moveSet.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
  };
}
