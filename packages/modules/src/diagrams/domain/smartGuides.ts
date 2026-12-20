// Guías magnéticas dinámicas (Smart Guides), alineación y distribución de nodos (Spec 017, T-009).
// TypeScript puro y estructural: cero dependencias de DOM ni de `content`.

export interface BoxRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GuideLine {
  axis: "x" | "y";
  pos: number;
  from: number;
  to: number;
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";

/** Calcula ajuste magnético y líneas guía al arrastrar una forma respecto a las demás. */
export function computeSmartGuides(
  moving: { x: number; y: number; w: number; h: number },
  others: readonly BoxRect[],
  threshold = 6,
): { x: number; y: number; guides: GuideLine[] } {
  let bestDx: number | null = null;
  let bestXDist = threshold + 1e-6;
  let guideX: GuideLine | null = null;

  let bestDy: number | null = null;
  let bestYDist = threshold + 1e-6;
  let guideY: GuideLine | null = null;

  const mx = [moving.x, moving.x + moving.w / 2, moving.x + moving.w];
  const my = [moving.y, moving.y + moving.h / 2, moving.y + moving.h];

  for (const o of others) {
    const ox = [o.x, o.x + o.w / 2, o.x + o.w];
    for (const mp of mx) {
      for (const op of ox) {
        const d = Math.abs(op - mp);
        if (d <= threshold && d < bestXDist) {
          bestXDist = d;
          bestDx = op - mp;
          guideX = {
            axis: "x",
            pos: op,
            from: Math.min(moving.y, o.y),
            to: Math.max(moving.y + moving.h, o.y + o.h),
          };
        }
      }
    }

    const oy = [o.y, o.y + o.h / 2, o.y + o.h];
    for (const mp of my) {
      for (const op of oy) {
        const d = Math.abs(op - mp);
        if (d <= threshold && d < bestYDist) {
          bestYDist = d;
          bestDy = op - mp;
          guideY = {
            axis: "y",
            pos: op,
            from: Math.min(moving.x, o.x),
            to: Math.max(moving.x + moving.w, o.x + o.w),
          };
        }
      }
    }
  }

  const guides: GuideLine[] = [];
  if (guideX) guides.push(guideX);
  if (guideY) guides.push(guideY);
  return {
    x: moving.x + (bestDx ?? 0),
    y: moving.y + (bestDy ?? 0),
    guides,
  };
}

/** Alinea 2+ nodos seleccionados según borde o centro. */
export function alignNodes<D extends { nodes: BoxRect[] }>(diagram: D, ids: readonly string[], mode: AlignMode): D {
  const set = new Set(ids);
  const picked = diagram.nodes.filter((n) => set.has(n.id));
  if (picked.length < 2) return diagram;

  const minX = Math.min(...picked.map((n) => n.x));
  const maxX = Math.max(...picked.map((n) => n.x + n.w));
  const centerX = (minX + maxX) / 2;
  const minY = Math.min(...picked.map((n) => n.y));
  const maxY = Math.max(...picked.map((n) => n.y + n.h));
  const centerY = (minY + maxY) / 2;

  return {
    ...diagram,
    nodes: diagram.nodes.map((n) => {
      if (!set.has(n.id)) return n;
      switch (mode) {
        case "left": return { ...n, x: minX };
        case "center": return { ...n, x: Math.round(centerX - n.w / 2) };
        case "right": return { ...n, x: maxX - n.w };
        case "top": return { ...n, y: minY };
        case "middle": return { ...n, y: Math.round(centerY - n.h / 2) };
        case "bottom": return { ...n, y: maxY - n.h };
      }
    }),
  };
}

/** Distribuye uniformemente 3+ nodos seleccionados a lo largo del eje horizontal o vertical. */
export function distributeNodes<D extends { nodes: BoxRect[] }>(diagram: D, ids: readonly string[], axis: DistributeAxis): D {
  const set = new Set(ids);
  const picked = diagram.nodes.filter((n) => set.has(n.id));
  if (picked.length < 3) return diagram;

  const sorted = [...picked].sort((a, b) => (axis === "horizontal" ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const span = axis === "horizontal" ? last.x + last.w - first.x : last.y + last.h - first.y;
  const totalSize = sorted.reduce((acc, n) => acc + (axis === "horizontal" ? n.w : n.h), 0);
  const gap = (span - totalSize) / (sorted.length - 1);

  const nextPos = new Map<string, number>();
  let cursor = axis === "horizontal" ? first.x : first.y;
  for (const n of sorted) {
    nextPos.set(n.id, Math.round(cursor));
    cursor += (axis === "horizontal" ? n.w : n.h) + gap;
  }

  return {
    ...diagram,
    nodes: diagram.nodes.map((n) => {
      const p = nextPos.get(n.id);
      if (p === undefined) return n;
      return axis === "horizontal" ? { ...n, x: p } : { ...n, y: p };
    }),
  };
}
