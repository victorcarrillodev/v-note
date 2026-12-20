// Generador determinista de trazos estilo boceto/pizarra en SVG puro (Spec 017, T-005).
// Sin dependencias externas; usa una semilla por id para que las figuras no vibren al redibujar.

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: string): () => number {
  let s = hashSeed(seed) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

/** Segmento recto con ligera curvatura orgánica determinista. */
export function sketchSegmentPath(x1: number, y1: number, x2: number, y2: number, seed: string, wobble = 1.4): string {
  const rng = makeRng(seed);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const j = (k = 1) => (rng() - 0.5) * 2 * wobble * k;
  const cx = x1 + dx * (0.45 + (rng() - 0.5) * 0.1) + nx * j();
  const cy = y1 + dy * (0.45 + (rng() - 0.5) * 0.1) + ny * j();
  const sx = x1 + j(0.45);
  const sy = y1 + j(0.45);
  const ex = x2 + j(0.45);
  const ey = y2 + j(0.45);
  return `M ${fmt(sx)} ${fmt(sy)} Q ${fmt(cx)} ${fmt(cy)} ${fmt(ex)} ${fmt(ey)}`;
}

/** Rectángulo de doble trazo suave estilo Excalidraw. */
export function sketchRectPath(w: number, h: number, seed: string, inset = 1): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = Math.max(inset + 1, w - inset);
  const y1 = Math.max(inset + 1, h - inset);
  const edges = [
    sketchSegmentPath(x0, y0, x1, y0, `${seed}:t`, 1.3),
    sketchSegmentPath(x1, y0, x1, y1, `${seed}:r`, 1.3),
    sketchSegmentPath(x1, y1, x0, y1, `${seed}:b`, 1.3),
    sketchSegmentPath(x0, y1, x0, y0, `${seed}:l`, 1.3),
  ];
  return edges.join(" ");
}

/** Rombo dibujado a mano. */
export function sketchDiamondPath(w: number, h: number, seed: string): string {
  const mx = w / 2;
  const my = h / 2;
  return [
    sketchSegmentPath(mx, 1, w - 1, my, `${seed}:ne`, 1.4),
    sketchSegmentPath(w - 1, my, mx, h - 1, `${seed}:se`, 1.4),
    sketchSegmentPath(mx, h - 1, 1, my, `${seed}:sw`, 1.4),
    sketchSegmentPath(1, my, mx, 1, `${seed}:nw`, 1.4),
  ].join(" ");
}

/** Elipse/óvalo irregular suave. */
export function sketchEllipsePath(w: number, h: number, seed: string, steps = 16): string {
  const rng = makeRng(seed);
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(1, w / 2 - 1.5);
  const ry = Math.max(1, h / 2 - 1.5);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    const jr = 1 + (rng() - 0.5) * 0.06;
    pts.push({ x: cx + Math.cos(a) * rx * jr, y: cy + Math.sin(a) * ry * jr });
  }
  const cmds: string[] = [`M ${fmt(pts[0]!.x)} ${fmt(pts[0]!.y)}`];
  for (let i = 0; i < steps; i++) {
    const p1 = pts[(i + 1) % steps]!;
    const p0 = pts[i]!;
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    cmds.push(`Q ${fmt(p0.x)} ${fmt(p0.y)} ${fmt(mx)} ${fmt(my)}`);
  }
  cmds.push("Z");
  return cmds.join(" ");
}
