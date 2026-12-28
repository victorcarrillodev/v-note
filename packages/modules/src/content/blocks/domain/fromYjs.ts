// Conversor PURO (sin React, DOM ni BlockNote): documento Yjs de una página -> bloques canónicos.
import * as Y from "yjs";
import { LAYOUT_TYPES, type Block, type Inline, type InlineText, type Styles, type TableContent } from "./types";

const MENTION = "mention";
const MATH = "math";
const SHORTCUT = "shortcut";
const LINK_MENTION = "linkmention";
const INLINE_ELEMENTS = new Set([MENTION, MATH, SHORTCUT, LINK_MENTION]);

const cleanProps = (attrs: Record<string, unknown>) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== "undefined") out[k] = v;
  return out;
};

function styleValue(v: unknown): true | string {
  if (v && typeof v === "object" && typeof (v as { stringValue?: unknown }).stringValue === "string") return (v as { stringValue: string }).stringValue;
  return typeof v === "string" ? v : true;
}

function inlineFromText(text: Y.XmlText): Inline[] {
  const items: Inline[] = [];
  for (const d of text.toDelta() as Array<{ insert: unknown; attributes?: Record<string, unknown> }>) {
    if (typeof d.insert !== "string") continue;
    const styles: Styles = {};
    let href: string | undefined;
    for (const [k, v] of Object.entries(d.attributes ?? {})) {
      if (k === "link") href = (v as { href?: string })?.href;
      else styles[k] = styleValue(v);
    }
    const t: InlineText = { type: "text", text: d.insert, styles };
    if (href !== undefined) {
      const last = items[items.length - 1];
      if (last?.type === "link" && last.href === href) last.content.push(t);
      else items.push({ type: "link", href, content: [t] });
    } else items.push(t);
  }
  return items;
}

const isElement = (n: unknown, name: string): n is Y.XmlElement => n instanceof Y.XmlElement && n.nodeName.toLowerCase() === name.toLowerCase();

/** Contenido en línea de un nodo: tramos de texto y menciones, en el orden en que aparecen. */
function inlineOf(node: Y.XmlElement): Inline[] {
  const items: Inline[] = [];
  for (const k of node.toArray()) {
    if (k instanceof Y.XmlText) items.push(...inlineFromText(k));
    else if (k instanceof Y.XmlElement) {
      const name = k.nodeName.toLowerCase();
      if (name === MATH) items.push({ type: "math", formula: String(k.getAttribute("formula") ?? "") });
      else if (name === SHORTCUT) items.push({ type: "shortcut", keys: String(k.getAttribute("keys") ?? "") });
      else if (name === LINK_MENTION) items.push({ type: "linkMention", url: String(k.getAttribute("url") ?? ""), title: String(k.getAttribute("title") ?? "") });
      else if (name === MENTION) items.push({ type: "mention", pageId: String(k.getAttribute("pageId") ?? ""), title: String(k.getAttribute("title") ?? "") });
    }
  }
  return items;
}

function tableContent(table: Y.XmlElement): TableContent {
  const rows = table.toArray().filter((r): r is Y.XmlElement => isElement(r, "tableRow"));
  const isHeader = (r: Y.XmlElement) => r.length > 0 && r.toArray().every((c) => isElement(c, "tableHeader"));
  const firstBody = rows.findIndex((r) => !isHeader(r));
  const headerRows = firstBody === -1 ? rows.length : firstBody;
  return {
    type: "table",
    ...(headerRows > 0 ? { headerRows } : {}),
    rows: rows.map((r) =>
      r
        .toArray()
        .filter((c): c is Y.XmlElement => isElement(c, "tableCell") || isElement(c, "tableHeader"))
        .map((cell) => {
          const para = cell.toArray().find((p) => isElement(p, "tableParagraph")) as Y.XmlElement | undefined;
          return para ? inlineOf(para) : [];
        }),
    ),
  };
}

const isBlock = (k: unknown): k is Y.XmlElement => k instanceof Y.XmlElement && (k.nodeName === "blockContainer" || LAYOUT_TYPES.has(k.nodeName));
const isInlineNode = (k: unknown): boolean =>
  k instanceof Y.XmlText || (k instanceof Y.XmlElement && INLINE_ELEMENTS.has(k.nodeName.toLowerCase()));

function container(c: Y.XmlElement): Block {
  if (LAYOUT_TYPES.has(c.nodeName)) return { id: String(c.getAttribute("id")), type: c.nodeName, props: cleanProps({ width: c.getAttribute("width") }), content: undefined, children: c.toArray().filter(isBlock).map(container) };
  const kids = c.toArray();
  const contentNode = kids.find((k) => k instanceof Y.XmlElement && !isElement(k, "blockGroup")) as Y.XmlElement | undefined;
  const group = kids.find((k) => isElement(k, "blockGroup")) as Y.XmlElement | undefined;
  const hasInline = contentNode?.toArray().some(isInlineNode) ?? false;
  return {
    id: String(c.getAttribute("id")),
    type: contentNode?.nodeName ?? "paragraph",
    props: cleanProps((contentNode?.getAttributes() as Record<string, unknown>) ?? {}),
    content: contentNode && isElement(contentNode, "table") ? tableContent(contentNode) : hasInline && contentNode ? inlineOf(contentNode) : undefined,
    children: group ? group.toArray().filter(isBlock).map(container) : [],
  };
}

/** Lee los bloques de una página (fragmento Yjs del editor) sin depender de BlockNote. */
export function fromYjs(fragment: Y.XmlFragment): Block[] {
  const group = fragment.toArray().find((k) => isElement(k, "blockGroup")) as Y.XmlElement | undefined;
  if (!group) return [];
  return group.toArray().filter(isBlock).map(container);
}
