import {
  isDiagramColorScheme,
  isDiagramLook,
  type DiagramColorScheme,
  type DiagramLook,
} from "@vnote/shared/design";

/** Metadatos comunes de cualquier diagrama (Spec 017, T-004). */
export interface DiagramMeta {
  title?: string;
  caption?: string;
  look?: DiagramLook;
  scheme?: DiagramColorScheme;
}

const MAX_TITLE = 120;
const MAX_CAPTION = 280;

function cleanText(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

/** Valida y limpia metadatos leídos desde almacenamiento o entrada del usuario. */
export function sanitizeDiagramMeta(raw: unknown): DiagramMeta | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: DiagramMeta = {};
  const title = cleanText(r.title, MAX_TITLE);
  const caption = cleanText(r.caption, MAX_CAPTION);
  if (title) out.title = title;
  if (caption) out.caption = caption;
  if (isDiagramLook(r.look)) out.look = r.look;
  if (isDiagramColorScheme(r.scheme)) out.scheme = r.scheme;
  return Object.keys(out).length ? out : undefined;
}

/** Normaliza metadatos quitando valores por defecto para mantener serialización compacta y determinista. */
export function normalizeDiagramMeta(meta: DiagramMeta | undefined): DiagramMeta | undefined {
  if (!meta) return undefined;
  const clean = sanitizeDiagramMeta(meta);
  if (!clean) return undefined;
  const out: DiagramMeta = {};
  if (clean.title) out.title = clean.title;
  if (clean.caption) out.caption = clean.caption;
  if (clean.look && clean.look !== "clean") out.look = clean.look;
  if (clean.scheme && clean.scheme !== "semantic") out.scheme = clean.scheme;
  return Object.keys(out).length ? out : undefined;
}
