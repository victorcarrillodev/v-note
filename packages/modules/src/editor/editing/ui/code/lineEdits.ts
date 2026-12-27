/** Ediciones por línea (comentar y sangrar) como funciones puras: reciben las líneas tocadas y devuelven los cambios de cada una. */
import { findLanguage } from "./languages";

/** En la línea `line`, quita `remove` caracteres desde `at` e inserta `text`. */
export interface LineEdit { readonly line: number; readonly at: number; readonly remove: number; readonly text: string }

export interface Indent { readonly kind: "space" | "tab"; readonly size: number }
export const indentUnit = (i: Indent): string => (i.kind === "tab" ? "\t" : " ".repeat(i.size));

const SLASHES = ["//", ""] as const;
const HASH = ["#", ""] as const;
const MARKUP = ["<!--", "-->"] as const;
/** Marcas de comentario por lenguaje; los que no están (texto, JSON) no tienen comentarios. */
const COMMENTS: Record<string, readonly [open: string, close: string]> = {
  javascript: SLASHES, typescript: SLASHES, rust: SLASHES, go: SLASHES, java: SLASHES, cpp: SLASHES, php: SLASHES,
  python: HASH, bash: HASH, yaml: HASH, sql: ["--", ""], css: ["/*", "*/"], html: MARKUP, markdown: MARKUP, xml: MARKUP,
};

const indentLength = (line: string): number => /^[ \t]*/.exec(line)![0].length;

/** Comenta las líneas o, si todas las de la selección (que puede abarcar más fragmentos) lo están, les quita el comentario. `null` si el lenguaje no tiene comentarios. */
export function commentEdits(lines: readonly string[], language: string, selection: readonly string[] = lines): LineEdit[] | null {
  const marks = COMMENTS[findLanguage(language)?.value ?? ""];
  if (!marks) return null;
  const [open, close] = marks;
  const filled = lines.map((text, line) => ({ text: text.trimEnd(), line })).filter((l) => l.text !== "");
  const all = selection.map((text) => text.trimEnd()).filter(Boolean);
  const targets = all.length ? filled : lines.map((text, line) => ({ text, line }));
  const commented = (text: string) => text.startsWith(open, indentLength(text)) && text.endsWith(close) && text.length - indentLength(text) >= open.length + close.length;
  if (all.length && all.every(commented)) {
    return filled.flatMap(({ text, line }) => {
      const at = indentLength(text);
      const space = text[at + open.length] === " " ? 1 : 0;
      const tail = close ? close.length + (text.at(-close.length - 1) === " " && text.length - close.length - 1 >= at + open.length + space ? 1 : 0) : 0;
      return [{ line, at, remove: open.length + space, text: "" }, ...(close ? [{ line, at: text.length - tail, remove: tail, text: "" }] : [])];
    });
  }
  // Todas las marcas en la misma columna, para que el bloque comentado conserve su forma.
  const at = Math.min(...targets.map((l) => indentLength(l.text)));
  return targets.flatMap(({ text, line }) => [{ line, at, remove: 0, text: `${open} ` }, ...(close ? [{ line, at: text.length, remove: 0, text: ` ${close}` }] : [])]);
}

/** Agrega una sangría a cada línea con texto. */
export const indentEdits = (lines: readonly string[], indent: Indent): LineEdit[] =>
  lines.flatMap((text, line) => (text.trim() ? [{ line, at: 0, remove: 0, text: indentUnit(indent) }] : []));

/** Quita a cada línea una sangría: un tabulador o hasta `size` espacios. */
export const outdentEdits = (lines: readonly string[], indent: Indent): LineEdit[] =>
  lines.flatMap((text, line) => {
    const remove = text.startsWith("\t") ? 1 : Math.min(/^ */.exec(text)![0].length, indent.size);
    return remove ? [{ line, at: 0, remove, text: "" }] : [];
  });
