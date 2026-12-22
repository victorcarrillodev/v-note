import type { Block } from "./types";

export type CodePart = { id: string; text: string; /** posición 1-based y total del archivo */ index: number; total: number; /** línea (1-based) donde empieza en el archivo completo */ startLine: number };
export type CodeFile = { name: string; /** lenguaje del primer fragmento; los demás lo heredan */ language: string; parts: CodePart[] };

const textOf = (b: Block): string => (Array.isArray(b.content) ? b.content.map((c) => ("text" in c ? c.text : "")).join("") : "");

/** Archivos formados por bloques `codeBlock` con la misma prop `file` en la página (en orden de aparición, hijos incluidos). Sin `file` = independiente. */
export function groupCodeFiles(blocks: Block[]): Map<string, CodeFile> {
  const files = new Map<string, CodeFile>();
  const walk = (list: Block[]) => {
    for (const b of list) {
      const name = typeof b.props.file === "string" ? b.props.file.trim() : "";
      if (b.type === "codeBlock" && name) {
        const f = files.get(name) ?? { name, language: String(b.props.language ?? "text"), parts: [] };
        const prev = f.parts.at(-1);
        const startLine = prev ? prev.startLine + prev.text.split("\n").length : 1;
        f.parts.push({ id: b.id, text: textOf(b), index: f.parts.length + 1, total: 0, startLine });
        files.set(name, f);
      }
      walk(b.children);
    }
  };
  walk(blocks);
  for (const f of files.values()) for (const p of f.parts) p.total = f.parts.length;
  return files;
}

/** Texto del archivo completo: los fragmentos unidos con salto de línea. */
export const joinFile = (f: CodeFile): string => f.parts.map((p) => p.text).join("\n");
