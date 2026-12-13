const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function privateV4([a, b]: number[]): boolean {
  return a === 0 || a === 10 || a === 127 || (a === 100 && b! >= 64 && b! <= 127) || (a === 169 && b === 254) || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168) || a! >= 224;
}

/** `https` hacia un host público: sin credenciales, sin nombres locales ni IP privadas/locales (RF-6, anti-SSRF). Es la primera barrera; el adaptador nativo la repite tras resolver el DNS. */
export function isPublicHttps(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return false;
  if (host.startsWith("[")) return false; // las IPv6 literales no se admiten
  const v4 = V4.exec(host);
  if (v4) { const o = v4.slice(1).map(Number); return o.every((n) => n <= 255) && !privateV4(o); }
  if (/^[\d.]+$/.test(host) || /^0x/i.test(host)) return false; // formas numéricas raras de IPv4
  if (!host.includes(".")) return false;
  return !/(^|\.)(localhost|local|localdomain|internal|lan|home|intranet|corp)$/.test(host);
}

/** Si el texto pegado es una sola URL `http(s)` (sin espacios ni saltos) la devuelve normalizada; si no, `null`. */
export function loneUrl(text: string): string | null {
  const s = text.trim();
  if (!s || /\s/.test(s)) return null;
  try { const u = new URL(s); return (u.protocol === "https:" || u.protocol === "http:") && u.hostname ? u.href : null; } catch { return null; }
}

/** Nombre del sitio para mostrar cuando no hay título: el host sin `www.`. */
export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
