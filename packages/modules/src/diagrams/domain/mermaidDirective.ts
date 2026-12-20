// Metadatos de un bloque Mermaid (spec 017, RF-20): viven en el propio código como una línea `%% vnote: {json}`,
// que Mermaid trata como comentario. Así el bloque sigue teniendo una sola propiedad (`code`) y es retrocompatible.
import { normalizeDiagramMeta, sanitizeDiagramMeta, type DiagramMeta } from "./meta";

const DIRECTIVE = /^\s*%%\s*vnote:\s*(\{.*\})\s*$/;

/** Separa la directiva del resto del código; una directiva dañada se ignora (y se conserva como comentario). */
export function readMermaidMeta(code: string): { meta: DiagramMeta | undefined; body: string } {
  const lines = code.split(/\r?\n/);
  const i = lines.findIndex((l) => DIRECTIVE.test(l));
  if (i < 0) return { meta: undefined, body: code };
  let meta: DiagramMeta | undefined;
  try { meta = normalizeDiagramMeta(sanitizeDiagramMeta(JSON.parse(DIRECTIVE.exec(lines[i]!)![1]!))); } catch { return { meta: undefined, body: code }; }
  lines.splice(i, 1);
  return { meta, body: lines.join("\n") };
}

/** Código con la directiva actualizada en la primera línea (o sin ella si no quedan metadatos). */
export function writeMermaidMeta(code: string, patch: Partial<DiagramMeta>): string {
  const { meta, body } = readMermaidMeta(code);
  const next = normalizeDiagramMeta({ ...meta, ...patch });
  return next ? `%% vnote: ${JSON.stringify(next)}\n${body}` : body;
}

/** Texto indexable del bloque: título, pie y el código sin la directiva. */
export function mermaidBlockText(code: string): string {
  const { meta, body } = readMermaidMeta(code);
  return [meta?.title, meta?.caption, body.trim()].filter((v): v is string => !!v).join("\n");
}
