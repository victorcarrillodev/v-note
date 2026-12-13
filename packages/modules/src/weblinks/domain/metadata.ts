import { isPublicHttps } from "./publicUrl";

export interface LinkMeta { title: string; description: string; imageUrl: string; siteName: string }

const MAX_HTML = 256 * 1024;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Texto plano: entidades decodificadas y sin etiquetas (RF-8: nunca se trata como HTML). */
function plain(s: string): string {
  return s
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => {
      if (n) return NAMED[n.toLowerCase()] ?? m;
      const c = d ? Number(d) : parseInt(x, 16);
      try { return String.fromCodePoint(c); } catch { return m; }
    })
    .replace(/\s+/g, " ").trim();
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) out[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

/** Título, descripción, imagen y nombre del sitio de una página (Open Graph, Twitter y `<title>`). `base` resuelve la imagen relativa. */
export function parseMetadata(html: string, base: string): LinkMeta {
  const head = html.slice(0, MAX_HTML);
  const meta: Record<string, string> = {};
  for (const m of head.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const a = attrs(m[0]), key = (a.property ?? a.name ?? "").toLowerCase();
    if (key && a.content !== undefined && !(key in meta)) meta[key] = a.content;
  }
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "";
  let imageUrl = "";
  const rawImg = (meta["og:image:secure_url"] ?? meta["og:image"] ?? meta["twitter:image"] ?? "").trim();
  if (rawImg) { try { const u = new URL(plain(rawImg), base).href; if (isPublicHttps(u)) imageUrl = u; } catch { /* sin imagen */ } }
  return {
    title: cut(plain(meta["og:title"] ?? meta["twitter:title"] ?? titleTag), 200),
    description: cut(plain(meta["og:description"] ?? meta["twitter:description"] ?? meta.description ?? ""), 500),
    imageUrl,
    siteName: cut(plain(meta["og:site_name"] ?? ""), 100),
  };
}
