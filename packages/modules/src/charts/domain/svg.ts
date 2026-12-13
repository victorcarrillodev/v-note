import { isToken, type Scene, type Shape, type Token } from "./scene";

export type ThemeColors = Record<Token, string>;
export const FALLBACK_COLORS: ThemeColors = { ink: "#37352F", muted: "#65635F", grid: "#E9E8E4", bg: "#FFFFFF" };

export const escapeXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number): string => String(Math.round(v * 100) / 100);
const FONT_FAMILY = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
export const TEXT_STYLE: Record<Extract<Shape, { k: "text" }>["role"], { size: number; weight: number; token: Token }> = {
  title: { size: 16, weight: 600, token: "ink" }, subtitle: { size: 12, weight: 400, token: "muted" }, ink: { size: 12, weight: 400, token: "ink" },
  muted: { size: 12, weight: 400, token: "muted" }, label: { size: 11, weight: 500, token: "ink" },
};

const paint = (c: string | undefined, theme: ThemeColors): string => (c === undefined ? "none" : isToken(c) ? theme[c] : c);

/** SVG autónomo (estilos incrustados, sin variables CSS ni recursos externos) de una escena (RF-7.2). */
export function sceneToSvg(scene: Scene, theme: ThemeColors, opts: { background: string | null; title: string; desc: string }): string {
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${n(scene.w)}" height="${n(scene.h)}" viewBox="0 0 ${n(scene.w)} ${n(scene.h)}" role="img" font-family="${FONT_FAMILY}"><title>${escapeXml(opts.title)}</title><desc>${escapeXml(opts.desc)}</desc>`];
  if (opts.background) out.push(`<rect width="${n(scene.w)}" height="${n(scene.h)}" fill="${opts.background}"/>`);
  for (const s of scene.shapes) {
    if (s.k === "rect") out.push(`<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" fill="${paint(s.fill, theme)}"${s.stroke ? ` stroke="${paint(s.stroke, theme)}"` : ""}${s.opacity !== undefined ? ` opacity="${s.opacity}"` : ""}/>`);
    else if (s.k === "path") out.push(`<path d="${s.d}"${s.at ? ` transform="translate(${n(s.at[0])} ${n(s.at[1])})"` : ""} fill="${paint(s.fill, theme)}" stroke="${paint(s.stroke, theme)}"${s.sw ? ` stroke-width="${s.sw}"` : ""}${s.opacity !== undefined ? ` opacity="${s.opacity}"` : ""}${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/>`);
    else if (s.k === "circle") out.push(`<circle cx="${n(s.cx)}" cy="${n(s.cy)}" r="${n(s.r)}" fill="${paint(s.fill, theme)}"${s.stroke ? ` stroke="${paint(s.stroke, theme)}"` : ""}${s.opacity !== undefined ? ` opacity="${s.opacity}"` : ""}/>`);
    else if (s.k === "line") out.push(`<line x1="${n(s.x1)}" y1="${n(s.y1)}" x2="${n(s.x2)}" y2="${n(s.y2)}" stroke="${theme[s.stroke]}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/>`);
    else if (s.k === "text") {
      const st = TEXT_STYLE[s.role];
      out.push(`<text x="${n(s.x)}" y="${n(s.y)}" font-size="${st.size}" font-weight="${st.weight}" fill="${s.fill ?? theme[st.token]}" text-anchor="${s.anchor ?? "start"}"${s.rotate ? ` transform="rotate(${s.rotate} ${n(s.x)} ${n(s.y)})"` : ""}>${escapeXml(s.text)}</text>`);
    } else {
      out.push(`<rect x="${n(s.x)}" y="${n(s.y + 3)}" width="12" height="12" rx="2" fill="${s.hidden ? "none" : s.color}" stroke="${s.color}"/><text x="${n(s.x + 18)}" y="${n(s.y + 13)}" font-size="12" fill="${theme.ink}"${s.hidden ? ' text-decoration="line-through"' : ""}>${escapeXml(s.name)}</text>`);
    }
  }
  out.push("</svg>");
  return out.join("");
}
