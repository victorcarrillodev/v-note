// Conexión rápida (spec 017, RF-25): crear y conectar la forma siguiente en una dirección, sin soltar el teclado ni el ratón.
import type { Result } from "@vnote/shared";
import { addNode, connect, reconnectEnd, type DEdge, type DNode, type Diagram } from "./diagram";
import { anchorPosition, type Anchor, type Shape } from "./anchors";

export type Dir = "n" | "e" | "s" | "w";
export const DIRS: readonly Dir[] = ["n", "e", "s", "w"];
const OPPOSITE: Record<Dir, Dir> = { n: "s", s: "n", e: "w", w: "e" };
/** Separación entre la forma de origen y la nueva. */
export const QUICK_GAP = 60;
const NO_CLONE: ReadonlySet<Shape> = new Set(["initial", "final", "bar", "note", "freeText", "brace", "container", "actor"]);

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: DNode, pad = 8) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

/** Forma de la siguiente: la misma que el origen salvo las que no tiene sentido repetir (inicio, fin, barra, nota…). */
export const nextShapeFor = (source: DNode): Shape => (NO_CLONE.has(source.shape) ? "process" : source.shape);

/** Esquina superior izquierda de la nueva forma: pegada al origen en la dirección y sin pisar a otra (se desplaza en perpendicular). */
function freeSpot(d: Diagram, src: DNode, dir: Dir, size: { w: number; h: number }): { x: number; y: number } {
  const cx = src.x + src.w / 2, cy = src.y + src.h / 2;
  const base = dir === "e" ? { x: src.x + src.w + QUICK_GAP, y: cy - size.h / 2 }
    : dir === "w" ? { x: src.x - QUICK_GAP - size.w, y: cy - size.h / 2 }
    : dir === "s" ? { x: cx - size.w / 2, y: src.y + src.h + QUICK_GAP }
    : { x: cx - size.w / 2, y: src.y - QUICK_GAP - size.h };
  const step = (dir === "e" || dir === "w" ? size.h : size.w) + 20;
  for (let i = 0; i < 24; i++) {
    const k = Math.ceil(i / 2) * (i % 2 === 0 ? 1 : -1); // 0, 1, -1, 2, -2…
    const p = dir === "e" || dir === "w" ? { x: base.x, y: base.y + k * step } : { x: base.x + k * step, y: base.y };
    if (!d.nodes.some((n) => n.id !== src.id && overlaps({ ...p, ...size }, n))) return { x: Math.round(p.x), y: Math.round(p.y) };
  }
  return { x: Math.round(base.x), y: Math.round(base.y) };
}

/** Crea la siguiente forma junto a `fromId` en `dir` y la conecta (origen → nueva). Devuelve también los ids para dejarla lista para escribir. */
export function quickConnect(d: Diagram, fromId: string, dir: Dir, shape?: Shape): Result<{ diagram: Diagram; nodeId: string; edgeId: string }> | null {
  const src = d.nodes.find((n) => n.id === fromId);
  if (!src) return null;
  const kind = shape ?? nextShapeFor(src);
  const probe = addNode(d, { shape: kind, x: 0, y: 0 }).node; // medidas por defecto de la forma
  const at = freeSpot(d, src, dir, { w: probe.w, h: probe.h });
  const added = addNode(d, { shape: kind, x: at.x, y: at.y, style: src.shape === kind ? src.style : undefined });
  const r = connect(added.diagram, { node: src.id, anchor: dir as Anchor }, { node: added.node.id, anchor: OPPOSITE[dir] as Anchor });
  if (!r.ok) return r as Result<never>;
  return { ok: true, value: { diagram: r.value.diagram, nodeId: added.node.id, edgeId: r.value.edge.id } } as Result<{ diagram: Diagram; nodeId: string; edgeId: string }>;
}

/** Convierte el extremo libre de un conector en una forma nueva centrada en ese punto y lo ata a ella (mini-selector al soltar en vacío). */
export function attachFreeEnd(d: Diagram, edge: DEdge, end: "from" | "to", shape: Shape): Result<{ diagram: Diagram; nodeId: string }> | null {
  const at = edge[end];
  if ("node" in at) return null;
  const probe = addNode(d, { shape, x: 0, y: 0 }).node;
  const other = edge[end === "to" ? "from" : "to"];
  const o = "node" in other ? d.nodes.find((n) => n.id === other.node) : undefined;
  const origin = o ? anchorPosition(o, (other as { anchor: Anchor }).anchor) : { x: at.x, y: at.y };
  // La forma se coloca de modo que el conector llegue a ella por el lado que mira al origen.
  const horizontal = Math.abs(at.x - origin.x) >= Math.abs(at.y - origin.y);
  const side: Anchor = horizontal ? (at.x >= origin.x ? "w" : "e") : (at.y >= origin.y ? "n" : "s");
  const x = side === "w" ? at.x : side === "e" ? at.x - probe.w : at.x - probe.w / 2;
  const y = side === "n" ? at.y : side === "s" ? at.y - probe.h : at.y - probe.h / 2;
  const added = addNode(d, { shape, x: Math.round(x), y: Math.round(y) });
  const r = reconnectEnd(added.diagram, edge.id, end, { node: added.node.id, anchor: side });
  if (!r.ok) return r as Result<never>;
  return { ok: true, value: { diagram: r.value, nodeId: added.node.id } } as Result<{ diagram: Diagram; nodeId: string }>;
}
