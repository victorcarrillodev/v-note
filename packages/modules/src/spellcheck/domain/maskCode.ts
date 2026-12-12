// En código solo se revisa el texto natural: comentarios y strings. El resto se tapa con espacios
// (los saltos de línea se conservan) para que las posiciones sigan siendo las del texto original.
export interface CodeToken { readonly from: number; readonly to: number; readonly cls: string }

const NATURAL = /^tok-(comment|string)/;

export function maskCode(text: string, tokens: readonly CodeToken[]): string {
  const keep = new Uint8Array(text.length);
  for (const t of tokens) if (NATURAL.test(t.cls)) keep.fill(1, t.from, Math.min(t.to, text.length));
  let out = "";
  for (let i = 0; i < text.length; i++) out += keep[i] || text[i] === "\n" ? text[i] : " ";
  return out;
}
