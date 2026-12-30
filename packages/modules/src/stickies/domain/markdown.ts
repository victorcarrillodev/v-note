import { normalizeTags } from "./types";

export type StickyLine =
  | { kind: "check"; lineIndex: number; checked: boolean; text: string }
  | { kind: "bullet"; lineIndex: number; text: string }
  | { kind: "text"; lineIndex: number; text: string };

export type StickyInline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; target: string }
  | { kind: "tag"; tag: string };

const CHECK_RE = /^(\s*[-*]\s+\[)([ xX])(\]\s*)(.*)$/;
const BULLET_RE = /^\s*[-*]\s+(.*)$/;
const INLINE_RE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[\[[^\]\n]+\]\]|(?:^|(?<=\s))#[A-Za-zÀ-ÿ0-9_-]+)/g;

/** Divide el cuerpo del post-it en líneas tipadas (checklist, viñeta o texto). */
export function parseStickyLines(body: string): StickyLine[] {
  if (!body) return [];
  return body.replace(/\r\n?/g, "\n").split("\n").map((line, lineIndex) => {
    const check = CHECK_RE.exec(line);
    if (check) return { kind: "check", lineIndex, checked: check[2]!.toLowerCase() === "x", text: check[4]! };
    const bullet = BULLET_RE.exec(line);
    if (bullet) return { kind: "bullet", lineIndex, text: bullet[1]! };
    return { kind: "text", lineIndex, text: line };
  });
}

/** Alterna el estado de una casilla de verificación en la línea indicada. */
export function toggleChecklistLine(body: string, lineIndex: number): string {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const target = lines[lineIndex];
  if (target === undefined) return body;
  const m = CHECK_RE.exec(target);
  if (!m) return body;
  const next = m[2]!.toLowerCase() === "x" ? " " : "x";
  lines[lineIndex] = `${m[1]}${next}${m[3]}${m[4]}`;
  return lines.join("\n");
}

/** Divide una línea en tokens en línea: negrita, cursiva, código, [[página]] y #etiqueta. */
export function parseInlineTokens(text: string): StickyInline[] {
  if (!text) return [];
  const out: StickyInline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ kind: "text", text: text.slice(last, idx) });
    const raw = m[0]!;
    if (raw.startsWith("**") && raw.endsWith("**")) out.push({ kind: "bold", text: raw.slice(2, -2) });
    else if (raw.startsWith("*") && raw.endsWith("*")) out.push({ kind: "italic", text: raw.slice(1, -1) });
    else if (raw.startsWith("`") && raw.endsWith("`")) out.push({ kind: "code", text: raw.slice(1, -1) });
    else if (raw.startsWith("[[") && raw.endsWith("]]")) out.push({ kind: "link", target: raw.slice(2, -2).trim() });
    else if (raw.startsWith("#")) out.push({ kind: "tag", tag: raw.slice(1) });
    last = idx + raw.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Extrae etiquetas `#etiqueta` únicas presentes en el cuerpo. */
export function extractInlineTags(body: string): string[] {
  const tags: string[] = [];
  for (const line of parseStickyLines(body)) {
    for (const tok of parseInlineTokens(line.text)) {
      if (tok.kind === "tag") tags.push(tok.tag);
    }
  }
  return normalizeTags(tags);
}

/** Extrae nombres/títulos de enlaces `[[página]]` únicos presentes en el cuerpo. */
export function extractPageLinks(body: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of parseStickyLines(body)) {
    for (const tok of parseInlineTokens(line.text)) {
      if (tok.kind === "link" && tok.target && !seen.has(tok.target)) {
        seen.add(tok.target);
        out.push(tok.target);
      }
    }
  }
  return out;
}

/** Agrega una línea de casilla `- [ ] ` al cuerpo sin requerir que el usuario conozca Markdown. */
export function appendChecklistLine(body: string): string {
  const trimmedEnd = body.replace(/\s+$/, "");
  return trimmedEnd ? `${trimmedEnd}\n- [ ] ` : "- [ ] ";
}

/** Agrega un enlace `[[título]]` a una página si aún no está presente. */
export function appendPageLink(body: string, pageTitle: string): string {
  const clean = pageTitle.trim();
  if (!clean) return body;
  const existing = extractPageLinks(body);
  if (existing.some((t) => t.toLowerCase() === clean.toLowerCase())) return body;
  const trimmedEnd = body.replace(/\s+$/, "");
  return trimmedEnd ? `${trimmedEnd}\n[[${clean}]]` : `[[${clean}]]`;
}

/** Detecta si una línea contiene únicamente etiquetas `#tag` (para no duplicarlas sobre el pie de la tarjeta). */
export function isTagOnlyLine(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const tokens = parseInlineTokens(trimmed);
  return tokens.length > 0 && tokens.every((tok) => tok.kind === "tag" || (tok.kind === "text" && tok.text.trim() === ""));
}
