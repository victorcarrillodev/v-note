import { chartMarkdown } from "./chartExport";
import { parseGallery } from "@vnote/modules/content";
import { formatShortcutKbd, inlineToText, type Block, type Inline } from "@vnote/modules/content";
import { isAttached, parseDiagram, type Endpoint } from "@vnote/modules/content";
import type { Anchor } from "@vnote/modules/content";

/** Nombre en español de cada punto de unión, para el Markdown legible del respaldo. */
const ANCHOR_ES: Record<Anchor, string> = { n: "arriba", ne: "arriba a la derecha", e: "derecha", se: "abajo a la derecha", s: "abajo", sw: "abajo a la izquierda", w: "izquierda", nw: "arriba a la izquierda" };
import { parseMatrix } from "@vnote/modules/content";
import { sortedEvents, parseTimeline } from "@vnote/modules/content";
import { parseTree, type TNode } from "@vnote/modules/content";
import { hasTocBlock, tocEntries, type TocEntry } from "@vnote/modules/content";

// `$` también se escapa: un «$» literal no debe reimportarse como ecuación en línea.
const esc = (s: string) => s.replace(/([\\`*_#[\]$])/g, "\\$1");

function inline(items: Inline[]): string {
  return items
    .map((i) => {
      if (i.type === "link") return `[${inline(i.content)}](${i.href})`;
      if (i.type === "linkMention") return `[${esc(i.title || i.url)}](${i.url})`;
      if (i.type === "mention") return `[${esc(i.title)}](page:${i.pageId})`;
      if (i.type === "math") return `$${i.formula}$`;
      if (i.type === "shortcut") return formatShortcutKbd(i.keys, esc);
      const st = i.styles;
      if (st.code) return `\`${i.text}\``;
      let t = esc(i.text);
      if (st.bold) t = `**${t}**`;
      if (st.italic) t = `*${t}*`;
      if (st.strike) t = `~~${t}~~`;
      if (st.underline) t = `<u>${t}</u>`;
      return t;
    })
    .join("");
}
const plain = inlineToText;
const text = (b: Block) => (Array.isArray(b.content) ? inline(b.content) : "");
const LISTS = new Set(["bulletListItem", "numberedListItem", "checkListItem", "toggleListItem"]);

function render(blocks: Block[], indent: string, toc: readonly TocEntry[]): string[] {
  const out: string[] = [];
  let n = 0;
  let prev: string | null = null;
  for (const b of blocks) {
    n = b.type === "numberedListItem" ? n + 1 : 0;
    // Las columnas no existen en Markdown: su contenido sale seguido, al mismo nivel.
    if (b.type === "columnList" || b.type === "column") {
      const inner = render(b.children, indent, toc);
      if (inner.length) { if (prev !== null) out.push(""); out.push(...inner); prev = b.type; }
      continue;
    }
    const lines: string[] = [];
    switch (b.type) {
      // Bloque «Índice» (RF-7.4): lista anidada de enlaces a los encabezados; sin encabezados no escribe nada.
      case "toc": {
        const top = Math.min(...toc.map((e) => e.level));
        for (const e of toc) lines.push(`${"  ".repeat(e.level - top)}- [${esc(e.text)}](#${e.anchor})`);
        break;
      }
      case "heading": lines.push(`${"#".repeat(Number(b.props.level) || 1)} ${text(b)}`); break;
      case "bulletListItem": case "toggleListItem": lines.push(`- ${text(b)}`); break;
      case "numberedListItem": lines.push(`${n}. ${text(b)}`); break;
      case "checkListItem": lines.push(`- [${b.props.checked ? "x" : " "}] ${text(b)}`); break;
      case "quote": lines.push(`> ${text(b)}`); break;
      case "divider": lines.push("---"); break;
      case "codeBlock": {
        // Los signos que Markdown o las comillas de `file=` interpretarían van como %XX; al importar se deshace.
        const file = (typeof b.props.file === "string" ? b.props.file.trim() : "").replace(/["%&\\`]/g, encodeURIComponent);
        // El fragmento oculto se exporta igual, con la marca `hidden` en la cabecera (RF-55).
        const meta = (file ? ` file=${/\s/.test(file) ? `"${file}"` : file}` : "") + (b.props.hidden === true ? " hidden" : "");
        // Con `file=` o `hidden` el lenguaje se escribe siempre (sin él, la primera palabra de la cabecera se leería como lenguaje).
        const language = String(b.props.language || "text");
        const lang = language !== "text" || meta ? language : "";
        const code = Array.isArray(b.content) ? plain(b.content) : "";
        // La valla es más larga que cualquiera que haya dentro del código; si no, lo cortaría a la mitad.
        const fence = "`".repeat(Math.max(2, ...(code.match(/`{3,}/g) ?? []).map((f) => f.length)) + 1);
        lines.push(fence + lang + meta, code.replaceAll("\n", `\n${indent}`), fence);
        break;
      }
      case "image": lines.push(`![${String(b.props.caption || b.props.name || "")}](${String(b.props.url ?? "")})`); break;
      case "gallery": parseGallery(b.props.images).forEach((g, i, a) => { if (i > 0 && a.length > 0) lines.push(""); lines.push(`![${g.caption || g.name}](${g.url})`); }); break;
      case "file": lines.push(`[${String(b.props.name || b.props.url || "")}](${String(b.props.url ?? "")})`); break;
      case "table": {
        const rows = b.content && !Array.isArray(b.content) ? b.content.rows : [];
        const cell = (c: Inline[]) => inline(c).replace(/\|/g, "\\|").replace(/\n/g, " ");
        rows.forEach((r, i) => {
          lines.push(`| ${r.map(cell).join(" | ")} |`);
          if (i === 0) lines.push(`| ${r.map(() => "---").join(" | ")} |`);
        });
        break;
      }
      case "task": {
        const when = [b.props.due ? `vence ${String(b.props.due)}` : "", b.props.remindAt ? `aviso ${String(b.props.remindAt)}` : ""].filter(Boolean).join(", ");
        lines.push(`- [${b.props.checked ? "x" : " "}] ${text(b)}${when ? ` (${when})` : ""}`);
        break;
      }
      case "chart": { const c = chartMarkdown(String(b.props.data ?? "")); if (c) lines.push(...c); else lines.push("> Gráfica (no se pudo leer)"); break; }
      case "diagram": {
        const d = parseDiagram(String(b.props.data ?? ""));
        if (!d.ok) { lines.push("> Diagrama (no se pudo leer)"); break; }
        const label = (e: Endpoint) => (isAttached(e) ? `${d.value.nodes.find((n) => n.id === e.node)?.text.trim() || "(sin texto)"} (${ANCHOR_ES[e.anchor]})` : "(extremo libre)");
        lines.push("> Diagrama");
        for (const n of d.value.nodes) lines.push(`> - ${n.text.trim() || "(sin texto)"} [${n.shape}]`);
        for (const e of d.value.edges) lines.push(`> - ${label(e.from)} → ${label(e.to)}${e.label.trim() ? ` (${e.label.trim()})` : ""}`);
        break;
      }
      case "mindmap": case "orgchart": {
        const r = parseTree(String(b.props.data ?? ""));
        lines.push(`> ${b.type === "mindmap" ? "Mapa mental" : "Organigrama"}`);
        if (r.ok) { const walk = (n: TNode, depth: number) => { lines.push(`> ${"  ".repeat(depth)}- ${n.text.trim() || "(sin texto)"}`); n.children.forEach((c) => walk(c, depth + 1)); }; walk(r.value.root, 0); }
        break;
      }
      case "timeline": {
        const r = parseTimeline(String(b.props.data ?? ""));
        lines.push("> Línea de tiempo");
        if (r.ok) for (const e of sortedEvents(r.value)) lines.push(`> - ${e.date}: ${e.title.trim() || "(sin título)"}`);
        break;
      }
      case "matrix": {
        const r = parseMatrix(String(b.props.data ?? ""));
        lines.push("> Matriz");
        if (r.ok) {
          const m = r.value;
          lines.push(`> | | ${m.cols.map((c) => c.title.trim() || "·").join(" | ")} |`);
          lines.push(`> |---|${m.cols.map(() => "---").join("|")}|`);
          for (const row of m.rows) lines.push(`> | ${row.title.trim() || "·"} | ${m.cols.map((c) => m.items.filter((i) => i.row === row.id && i.col === c.id).map((i) => i.text).join("; ")).join(" | ")} |`);
        }
        break;
      }
      case "equation": lines.push("$$", ...String(b.props.formula ?? "").split(/\r?\n/), "$$"); break;
      case "mermaid": lines.push("```mermaid", ...String(b.props.code ?? "").split(/\r?\n/), "```"); break;
      case "flashcard": lines.push(`> **P:** ${String(b.props.front ?? "").replace(/\n/g, " ")}`, `> **R:** ${String(b.props.back ?? "").replace(/\n/g, " ")}`); break;
      case "databaseView": lines.push(`> Vista de base de datos (${String(b.props.databaseId ?? "")})`); break;
      case "callout": lines.push(`> **${String(b.props.variant ?? "info")}:** ${text(b)}`); break;
      case "linkCard": {
        const url = String(b.props.url ?? "");
        lines.push(`[${String(b.props.title || url)}](${url})`);
        if (b.props.description) lines.push(`> ${String(b.props.description).replace(/\s+/g, " ")}`);
        break;
      }
      case "embed": {
        const url = String(b.props.url ?? "");
        lines.push(`[${url}](${url})`);
        break;
      }
      default: lines.push(text(b));
    }
    if (lines.length === 0) continue; // p. ej. un índice sin encabezados
    const family = LISTS.has(b.type) ? "list" : b.type;
    if (prev !== null && !(family === "list" && prev === "list")) out.push("");
    out.push(...lines.map((l) => (l === "" ? l : indent + l)));
    if (b.children.length) out.push(...render(b.children, indent + "  ", toc).filter((l, i, a) => !(l === "" && (i === 0 || a[i - 1] === ""))));
    prev = family;
  }
  return out;
}

/** Markdown legible de una página (RF-15). El detalle sin pérdida (colores, diagramas...) va en el JSON. */
export function blocksToMarkdown(blocks: Block[], description: string | null = null): string {
  const lines = render(blocks, "", hasTocBlock(blocks) ? tocEntries(blocks) : []);
  // La descripción de la página (spec 005, RNF-8) va en cursiva al principio, bajo el título que ya da el nombre del archivo.
  const intro = description ? [`*${description.replace(/\*/g, "\\*")}*`, ...(lines.length ? [""] : [])] : [];
  const all = [...intro, ...lines];
  return all.length ? all.join("\n") + "\n" : "";
}
