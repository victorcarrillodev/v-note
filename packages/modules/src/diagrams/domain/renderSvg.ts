// Contorno SVG de las figuras nuevas de v3 (spec 017, RF-14, RF-15), compartido por la exportación. TS puro y sin estilos:
// quien llama pasa `paint` (relleno y trazo ya resueltos) y `ink` (color de líneas interiores).
import { ENTITY_HEADER_H } from "./er";

export type SvgBox = { x: number; y: number; w: number; h: number };
const r2 = (v: number) => String(Math.round(v * 100) / 100);
const pts = (list: [number, number][]) => list.map(([x, y]) => `${r2(x)},${r2(y)}`).join(" ");

/** Marcado SVG del contorno de una figura v3, o `null` si la figura no es de v3 (la dibuja quien llama). `freeText` no tiene contorno. */
export function v3ShapeSvg(shape: string, b: SvgBox, paint: string, ink: string): string | null {
  const { x, y, w, h } = b;
  const cx = x + w / 2, cy = y + h / 2;
  const ellipse = (rx: number, ry: number, attrs = paint, ey = cy) => `<ellipse cx="${r2(cx)}" cy="${r2(ey)}" rx="${r2(rx)}" ry="${r2(ry)}" ${attrs}/>`;
  const line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${ink}" stroke-width="1"/>`;
  switch (shape) {
    case "entity": return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" ${paint}/>` + line(x, y + ENTITY_HEADER_H, x + w, y + ENTITY_HEADER_H);
    case "cylinder": {
      const ry = Math.min(12, h / 4);
      return `<path d="M${r2(x)} ${r2(y + ry)}A${r2(w / 2)} ${r2(ry)} 0 0 1 ${r2(x + w)} ${r2(y + ry)}V${r2(y + h - ry)}A${r2(w / 2)} ${r2(ry)} 0 0 1 ${r2(x)} ${r2(y + h - ry)}Z" ${paint}/>`
        + `<path d="M${r2(x)} ${r2(y + ry)}A${r2(w / 2)} ${r2(ry)} 0 0 0 ${r2(x + w)} ${r2(y + ry)}" fill="none" stroke="${ink}" stroke-width="1"/>`;
    }
    case "queue": {
      const rx = Math.min(12, w / 4);
      return `<path d="M${r2(x + rx)} ${r2(y)}H${r2(x + w - rx)}A${r2(rx)} ${r2(h / 2)} 0 0 1 ${r2(x + w - rx)} ${r2(y + h)}H${r2(x + rx)}A${r2(rx)} ${r2(h / 2)} 0 0 1 ${r2(x + rx)} ${r2(y)}Z" ${paint}/>`
        + `<path d="M${r2(x + w - rx)} ${r2(y)}A${r2(rx)} ${r2(h / 2)} 0 0 0 ${r2(x + w - rx)} ${r2(y + h)}" fill="none" stroke="${ink}" stroke-width="1"/>`;
    }
    case "cloud": {
      const p = (fx: number, fy: number) => `${r2(x + w * fx)} ${r2(y + h * fy)}`;
      return `<path d="M${p(0.25, 0.85)}C${p(0.02, 0.85)} ${p(0.02, 0.5)} ${p(0.2, 0.45)}C${p(0.18, 0.15)} ${p(0.5, 0.05)} ${p(0.58, 0.3)}C${p(0.7, 0.1)} ${p(0.95, 0.25)} ${p(0.88, 0.5)}C${p(1, 0.6)} ${p(0.95, 0.88)} ${p(0.78, 0.85)}Z" ${paint}/>`;
    }
    case "doc": {
      const wave = Math.min(10, h / 6);
      return `<path d="M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(y + h - wave)}C${r2(x + w * 0.75)} ${r2(y + h - 3 * wave)} ${r2(x + w * 0.25)} ${r2(y + h + wave)} ${r2(x)} ${r2(y + h - wave)}Z" ${paint}/>`;
    }
    case "hexagon": {
      const d = Math.min(w / 4, h / 2);
      return `<polygon points="${pts([[x + d, y], [x + w - d, y], [x + w, cy], [x + w - d, y + h], [x + d, y + h], [x, cy]])}" ${paint}/>`;
    }
    case "circle": return ellipse(w / 2, h / 2);
    case "doubleCircle": return ellipse(w / 2, h / 2) + ellipse(Math.max(0, w / 2 - 5), Math.max(0, h / 2 - 5), `fill="none" stroke="${ink}" stroke-width="1.5"`);
    case "memoryCell": return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" ${paint}/>` + line(x + w * 0.3, y, x + w * 0.3, y + h);
    case "pyramidLevel": {
      const d = Math.min(w / 4, h * 0.6);
      return `<polygon points="${pts([[x + d, y], [x + w - d, y], [x + w, y + h], [x, y + h]])}" ${paint}/>`;
    }
    case "brace": {
      const mx = x + w / 2;
      return `<path d="M${r2(x + w)} ${r2(y)}Q${r2(mx)} ${r2(y)} ${r2(mx)} ${r2(y + h * 0.15)}V${r2(cy - h * 0.1)}Q${r2(mx)} ${r2(cy)} ${r2(x)} ${r2(cy)}Q${r2(mx)} ${r2(cy)} ${r2(mx)} ${r2(cy + h * 0.1)}V${r2(y + h * 0.85)}Q${r2(mx)} ${r2(y + h)} ${r2(x + w)} ${r2(y + h)}" fill="none" stroke="${ink}" stroke-width="2"/>`;
    }
    case "container": return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="10" ${paint} fill-opacity="0.12" stroke-dasharray="6 4"/>`;
    case "server": {
      const u = h / 3, dot = (n: number) => `<circle cx="${r2(x + w * 0.8)}" cy="${r2(y + u * n + u / 2)}" r="2.5" fill="${ink}"/>`;
      return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" ${paint}/>` + line(x, y + u, x + w, y + u) + line(x, y + 2 * u, x + w, y + 2 * u) + dot(0) + dot(1) + dot(2);
    }
    case "firewall": {
      const rows = 3, rh = h / rows;
      let s = `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" ${paint}/>`;
      for (let i = 1; i < rows; i++) s += line(x, y + rh * i, x + w, y + rh * i);
      for (let i = 0; i < rows; i++) { const off = i % 2 ? w / 4 : w / 2; for (let c = off; c < w; c += w / 2) s += line(x + c, y + rh * i, x + c, y + rh * (i + 1)); }
      return s;
    }
    case "router": {
      const ant = (fx: number) => line(x + w * fx, y, x + w * fx, y + h * 0.35);
      return `<rect x="${r2(x)}" y="${r2(y + h * 0.35)}" width="${r2(w)}" height="${r2(h * 0.65)}" rx="4" ${paint}/>` + ant(0.2) + ant(0.8) + [0.15, 0.3, 0.45].map((f) => `<circle cx="${r2(x + w * f)}" cy="${r2(y + h * 0.675)}" r="2.5" fill="${ink}"/>`).join("");
    }
    case "laptop": {
      const sh = h * 0.78, inset = Math.min(8, w / 12);
      return `<rect x="${r2(x + w * 0.1)}" y="${r2(y)}" width="${r2(w * 0.8)}" height="${r2(sh)}" rx="3" ${paint}/>`
        + `<path d="M${r2(x)} ${r2(y + h)}H${r2(x + w)}L${r2(x + w - inset)} ${r2(y + sh)}H${r2(x + inset)}Z" ${paint}/>`;
    }
    case "mobile": return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${r2(Math.min(10, w / 4))}" ${paint}/>` + line(x + w * 0.35, y + h * 0.07, x + w * 0.65, y + h * 0.07) + `<circle cx="${r2(cx)}" cy="${r2(y + h * 0.92)}" r="2.5" fill="${ink}"/>`;
    case "person": {
      const r = Math.min(w, h) * 0.2;
      return `<circle cx="${r2(cx)}" cy="${r2(y + r + 1)}" r="${r2(r)}" ${paint}/>` + `<path d="M${r2(x)} ${r2(y + h)}V${r2(y + h * 0.7)}A${r2(w / 2)} ${r2(h * 0.25)} 0 0 1 ${r2(x + w)} ${r2(y + h * 0.7)}V${r2(y + h)}Z" ${paint}/>`;
    }
    case "globe": return ellipse(w / 2, h / 2) + ellipse(w / 5, h / 2, `fill="none" stroke="${ink}" stroke-width="1"`) + line(x, cy, x + w, cy) + line(cx, y, cx, y + h);
    case "disk": {
      const ry = Math.min(10, h / 5), band = (dy: number) => `<path d="M${r2(x)} ${r2(y + dy)}A${r2(w / 2)} ${r2(ry)} 0 0 0 ${r2(x + w)} ${r2(y + dy)}" fill="none" stroke="${ink}" stroke-width="1"/>`;
      return `<path d="M${r2(x)} ${r2(y + ry)}A${r2(w / 2)} ${r2(ry)} 0 0 1 ${r2(x + w)} ${r2(y + ry)}V${r2(y + h - ry)}A${r2(w / 2)} ${r2(ry)} 0 0 1 ${r2(x)} ${r2(y + h - ry)}Z" ${paint}/>` + band(ry) + band(ry + (h - 2 * ry) / 2 + ry / 2);
    }
    case "loadBalancer": {
      const ys = [0.22, 0.5, 0.78], lx = x + w * 0.22, rx = x + w * 0.78;
      return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${r2(Math.min(14, h / 4))}" ${paint}/>`
        + `<circle cx="${r2(lx)}" cy="${r2(cy)}" r="3.5" fill="${ink}"/>` + ys.map((f) => line(lx, cy, rx, y + h * f) + `<circle cx="${r2(rx)}" cy="${r2(y + h * f)}" r="3" fill="${ink}"/>`).join("");
    }
    case "api": {
      const u = Math.min(w, h) * 0.18;
      const chev = (px: number, dir: number) => `<path d="M${r2(px - dir * u)} ${r2(cy - u)}L${r2(px)} ${r2(cy)}L${r2(px - dir * u)} ${r2(cy + u)}" fill="none" stroke="${ink}" stroke-width="2"/>`;
      return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${r2(Math.min(12, h / 4))}" ${paint}/>` + chev(x + w * 0.3, -1) + chev(x + w * 0.7, 1) + line(cx + u / 2, cy - u, cx - u / 2, cy + u);
    }
    case "cache": return `<polygon points="${pts([[x + w * 0.6, y], [x + w * 0.15, y + h * 0.55], [x + w * 0.45, y + h * 0.55], [x + w * 0.35, y + h], [x + w * 0.85, y + h * 0.4], [x + w * 0.55, y + h * 0.4]])}" ${paint}/>`;
    case "lock": {
      const bodyY = y + h * 0.42, sr = w * 0.3;
      return `<path d="M${r2(cx - sr)} ${r2(bodyY)}V${r2(y + sr)}A${r2(sr)} ${r2(sr)} 0 0 1 ${r2(cx + sr)} ${r2(y + sr)}V${r2(bodyY)}" fill="none" stroke="${ink}" stroke-width="3"/>`
        + `<rect x="${r2(x)}" y="${r2(bodyY)}" width="${r2(w)}" height="${r2(h * 0.58)}" rx="4" ${paint}/>` + `<circle cx="${r2(cx)}" cy="${r2(bodyY + h * 0.29)}" r="3.5" fill="${ink}"/>`;
    }
    case "gear": {
      const n = 8, ro = Math.min(w, h) / 2, ri = ro * 0.78, list: [number, number][] = [];
      for (let i = 0; i < n; i++) for (const [a, r] of [[-0.22, ri], [-0.14, ro], [0.14, ro], [0.22, ri]] as const) { const t = ((i + a) / n) * 2 * Math.PI; list.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
      return `<polygon points="${pts(list)}" ${paint}/>` + `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(ro * 0.3)}" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
    }
    case "mail": return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="4" ${paint}/>` + `<path d="M${r2(x)} ${r2(y)}L${r2(cx)} ${r2(y + h * 0.58)}L${r2(x + w)} ${r2(y)}" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
    case "package": {
      const t = h * 0.28;
      return `<polygon points="${pts([[cx, y], [x + w, y + t], [cx, y + 2 * t], [x, y + t]])}" ${paint}/>` + `<polygon points="${pts([[x, y + t], [cx, y + 2 * t], [cx, y + h], [x, y + h - t]])}" ${paint}/>` + `<polygon points="${pts([[x + w, y + t], [cx, y + 2 * t], [cx, y + h], [x + w, y + h - t]])}" ${paint}/>`;
    }
    case "monitor": {
      const sh = h * 0.74;
      return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(sh)}" rx="4" ${paint}/>` + line(cx, y + sh, cx, y + h * 0.92) + line(x + w * 0.3, y + h * 0.92, x + w * 0.7, y + h * 0.92);
    }
    case "freeText": return "";
    default: return null;
  }
}
