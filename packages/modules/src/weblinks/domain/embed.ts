export interface EmbedInfo { src: string; title: string; ratio: number }

/** Sitios cuyo contenido se puede incrustar (RF-2). La CSP `frame-src` de la app debe listar exactamente estos hosts. */
export const EMBED_FRAME_HOSTS = ["https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://www.google.com", "https://www.figma.com", "https://www.loom.com"] as const;

const host = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, "");
const ID = /^[\w-]{6,20}$/;

/** Dirección de incrustación de una liga permitida, o `null` si el sitio no está en la lista. */
export function embedFor(raw: string): EmbedInfo | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const h = host(u), parts = u.pathname.split("/").filter(Boolean);
  if (h === "youtu.be" && parts[0] && ID.test(parts[0])) return { src: `https://www.youtube-nocookie.com/embed/${parts[0]}`, title: "YouTube", ratio: 16 / 9 };
  if (h === "youtube.com" || h === "m.youtube.com") {
    const id = parts[0] === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live"].includes(parts[0] ?? "") ? parts[1] : null;
    if (id && ID.test(id)) return { src: `https://www.youtube-nocookie.com/embed/${id}`, title: "YouTube", ratio: 16 / 9 };
  }
  if (h === "vimeo.com" && parts[0] && /^\d+$/.test(parts[0])) return { src: `https://player.vimeo.com/video/${parts[0]}`, title: "Vimeo", ratio: 16 / 9 };
  if (h === "loom.com" && parts[0] === "share" && parts[1] && /^[a-f0-9]{16,40}$/i.test(parts[1])) return { src: `https://www.loom.com/embed/${parts[1]}`, title: "Loom", ratio: 16 / 9 };
  if (h === "figma.com" && ["file", "design", "proto", "board"].includes(parts[0] ?? "")) return { src: `https://www.figma.com/embed?embed_host=vnote&url=${encodeURIComponent(u.href)}`, title: "Figma", ratio: 4 / 3 };
  if (h === "google.com" && parts[0] === "maps" && parts[1] === "embed") return { src: u.href, title: "Google Maps", ratio: 4 / 3 };
  return null;
}
