// Portapapeles de bloques (spec 018 §2): qué bloques abarca la selección, cómo se escriben, cómo se leen y dónde se insertan.
import { createExtension, nodeToBlock } from "@blocknote/core";
import { Fragment, DOMParser as SchemaParser, Slice } from "prosemirror-model";
import { NodeSelection, Plugin, PluginKey, TextSelection, type Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isSafeUrl } from "@vnote/shared/html";
import { blocksToPlainText, inlineToText, parseGallery, serializeGallery, type Block, type Inline } from "@vnote/modules/content";
import { blocksToHtml, collectAssetUrls, newReport, type ResolvedAsset } from "@vnote/modules/export";
import type { LooseEditor } from "./looseEditor";

export type ClipBlock = { id?: string; type: string; props: Record<string, unknown>; content?: unknown; children: ClipBlock[] };
type OwnBlock = ClipBlock & { id: string };
/** `node`: un bloque señalado entero; `whole`: su texto completo; `cut`: varios bloques con los extremos recortados; `inline`: un trozo de texto. */
export type Picked = { kind: "node" | "whole" | "cut" | "inline"; blocks: OwnBlock[] };
export type Clip = { blocks: ClipBlock[]; ids: Set<string>; kind: string | undefined; spaceId: string | null };

const INTERNAL = "blocknote/html";
const elementOf = (n: Node | null): Element | null => (n instanceof Element ? n : (n?.parentElement ?? null));

/** Texto seleccionado dentro de una zona que el editor no gobierna: un bloque sin texto propio (se toma entero) o un panel suyo (`"foreign"`). */
function pickedInWidget(editor: LooseEditor): Picked | "foreign" | null {
  const s = window.getSelection();
  if (!s || s.isCollapsed) return null;
  const shared = (selector: string) => { const a = elementOf(s.anchorNode)?.closest(selector); return a && a === elementOf(s.focusNode)?.closest(selector) ? a : null; };
  const block = editor.getBlock(shared(".bn-block-content")?.closest("[data-id]")?.getAttribute("data-id") ?? "");
  if (block && editor.schema.blockSchema[block.type].content === "none") return { kind: "node", blocks: [block] };
  return shared('[contenteditable="false"]') ? "foreign" : null;
}

/** Lo que se copia o se reemplaza. `null`: nada, o una selección que ya resuelve el editor (celdas sueltas de una tabla). */
export function pickedBlocks(editor: LooseEditor): Picked | "foreign" | null {
  const widget = pickedInWidget(editor);
  if (widget) return widget;
  const sel = (editor.prosemirrorView as EditorView).state.selection;
  if (sel.empty) return null;
  const whole = (kind: "node" | "whole", id: string): Picked | null => { const b = editor.getBlock(id); return b ? { kind, blocks: [b] } : null; };
  if (sel instanceof NodeSelection && !sel.node.isInline) return whole("node", sel.node.attrs.id ?? sel.$from.parent.attrs.id);
  const cells = sel as Selection & { isColSelection?(): boolean; isRowSelection?(): boolean };
  if (cells.isColSelection && cells.isRowSelection) return cells.isColSelection() && cells.isRowSelection() ? whole("whole", editor.getTextCursorPosition().block.id) : null;
  const { blocks, blockCutAtStart, blockCutAtEnd } = editor.getSelectionCutBlocks() as { blocks: OwnBlock[]; blockCutAtStart?: string; blockCutAtEnd?: string };
  const { $from, $to } = sel, text = $from.parent;
  if ($from.sameParent($to) && text.inlineContent && (text.type.name === "tableParagraph" || $from.parentOffset > 0 || $to.parentOffset < text.content.size)) {
    const first = blocks[0]!, content = first.type === "table" ? (first.content as TableJson).rows[0]!.cells[0]!.content : first.content;
    return { kind: "inline", blocks: [{ ...first, type: "paragraph", props: {}, content, children: [] }] };
  }
  if ((blockCutAtStart || blockCutAtEnd) && !$from.sameParent($to)) return { kind: "cut", blocks };
  return { kind: "whole", blocks: blocks.map((b) => editor.getBlock(b.id)) };
}

// ── Escribir ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type InlineJson = { type: string; text?: string; styles?: Record<string, unknown>; href?: string; content?: InlineJson[]; props?: Record<string, unknown> };
type TableJson = { headerRows?: number; rows: { cells: { content: InlineJson[] }[] }[] };

const inlineOf = (items: InlineJson[]): Inline[] => items.map((i) => (i.props ? { type: i.type, ...i.props } : i) as Inline);
/** Del editor al modelo canónico, que es lo que entienden la exportación y el texto plano. */
function canonical(b: ClipBlock, label: string): Block {
  const base = { id: b.id ?? "", props: b.props, children: b.children.map((c) => canonical(c, label)) };
  if (b.type === "table") {
    const { headerRows, rows } = b.content as TableJson;
    return { ...base, type: b.type, content: { type: "table", headerRows, rows: rows.map((r) => r.cells.map((c) => inlineOf(c.content))) } };
  }
  // Fuera de la app una vista no puede traer sus filas; video y audio se entregan como un archivo con su nombre.
  if (b.type === "databaseView") return { ...base, type: "paragraph", props: {}, content: [{ type: "text", text: label, styles: {} }] };
  if (b.type === "video" || b.type === "audio" || b.type === "file") return { ...base, type: "file", props: { ...b.props, name: [b.props.name, b.props.caption].filter(Boolean).join(" · "), caption: "" }, content: undefined };
  return { ...base, type: b.type, content: Array.isArray(b.content) ? inlineOf(b.content as InlineJson[]) : undefined };
}

/** Un bloque por línea, con viñetas, números y casillas, y sin los signos de Markdown. */
export function plainText(blocks: Block[], indent = ""): string {
  let n = 0;
  return blocks.map((b) => {
    n = b.type === "numberedListItem" ? (n || Number(b.props.start ?? 1) - 1) + 1 : 0;
    const box = b.props.checked ? "[x] " : "[ ] ";
    const mark = { bulletListItem: "- ", toggleListItem: "- ", numberedListItem: `${n}. `, checkListItem: box, task: box }[b.type] ?? "";
    const own = b.type === "table" && b.content && !Array.isArray(b.content) ? b.content.rows.map((r) => r.map(inlineToText).join("\t")).join("\n")
      : b.type === "linkCard" || b.type === "embed" ? [b.props.title, b.props.description, b.props.url].filter(Boolean).join("\n")
      : b.type === "divider" ? "---"
      : blocksToPlainText([{ ...b, children: [] }]);
    const lines = own ? own.split("\n").map((l, i) => indent + (i === 0 ? mark : "") + l) : [];
    const kids = plainText(b.children, b.type === "columnList" || b.type === "column" ? indent : `${indent}  `);
    return [...lines, ...(kids ? [kids] : [])].join("\n");
  }).filter(Boolean).join("\n");
}

const MAX_IMAGE = 1600;
/** La imagen ya dibujada, incrustada: fuera de la app nadie puede abrir un `asset:`. */
function toDataUri(img: HTMLImageElement): string | null {
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!img.complete || !w || !h) return null;
  const scale = Math.min(1, MAX_IMAGE / Math.max(w, h)), canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  try { canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height); return canvas.toDataURL("image/png"); } catch { return null; }
}
// shortcut: solo viajan las imágenes que ya están cargadas en pantalla (el evento de copia no puede esperar); si hace falta, leerlas del almacén antes.
function drawnAssets(editor: LooseEditor, blocks: Block[], into = new Map<string, ResolvedAsset>()): Map<string, ResolvedAsset> {
  for (const b of blocks) {
    const urls = collectAssetUrls([{ ...b, children: [] }]);
    const imgs = urls.length ? (editor.prosemirrorView as EditorView).dom.querySelector(`[data-id="${CSS.escape(b.id)}"] .bn-block-content`)?.querySelectorAll("img") : undefined;
    if (imgs?.length === urls.length) urls.forEach((u, i) => { const dataUri = toDataUri(imgs[i]!); if (dataUri) into.set(u, { dataUri }); });
    drawnAssets(editor, b.children, into);
  }
  return into;
}

/** Escribe los tres formatos. Lanza si el portapapeles no los acepta: quien llama avisa y, al cortar, no borra nada. */
export function writeClipboard(data: DataTransfer, editor: LooseEditor, picked: Picked, o: { spaceId: string | null; databaseLabel: string }): void {
  const holder = document.implementation.createHTMLDocument("").createElement("div");
  if (o.spaceId) holder.dataset.spaceId = o.spaceId;
  holder.dataset.picked = picked.kind;
  holder.innerHTML = editor.blocksToFullHTML(picked.blocks);
  const blocks = picked.blocks.map((b) => canonical(b, o.databaseLabel));
  const html = blocksToHtml(blocks, { assets: drawnAssets(editor, blocks), databases: new Map(), pageAnchors: new Map(), report: newReport() });
  data.clearData();
  data.setData(INTERNAL, holder.outerHTML);
  data.setData("text/html", picked.kind === "inline" ? html.replace(/^<p>|<\/p>$/g, "") : html);
  data.setData("text/plain", plainText(blocks) || "\n"); // el navegador descarta un formato vacío (p. ej. un diagrama sin figuras)
}

// ── Leer (entrada no confiable) ───────────────────────────────────────────────────────────────────────────────────────

type PropSpecs = Record<string, { default?: unknown; type?: string; values?: readonly unknown[] }>;
const URL_PROPS = new Set(["url", "image"]);

/** Las mismas propiedades sin direcciones peligrosas; de una galería se quitan solo esas imágenes. */
function safeProps(type: string, props: Record<string, unknown>): Record<string, unknown> {
  const out = { ...props };
  for (const key of URL_PROPS) if (typeof out[key] === "string" && !isSafeUrl(out[key])) out[key] = "";
  if (type === "gallery") {
    const images = parseGallery(out.images), safe = images.filter((g) => isSafeUrl(g.url));
    if (safe.length < images.length) out.images = serializeGallery(safe);
  }
  return out;
}

/** Solo las propiedades del esquema; las que faltan o no cuadran vuelven a su valor de serie. */
function cleanProps(type: string, specs: PropSpecs, props: Record<string, unknown>): Record<string, unknown> {
  return safeProps(type, Object.fromEntries(Object.entries(specs).map(([key, spec]) => {
    const v = props[key];
    const ok = typeof v === (spec.type ?? typeof spec.default) && (!spec.values || spec.values.includes(v)) && (typeof v !== "number" || Number.isFinite(v));
    return [key, ok ? v : spec.default];
  })));
}

const safeNodes = (nodes: Fragment): Fragment => Fragment.fromArray(nodes.content.map((n) => {
  const marks = n.marks.filter((m) => typeof m.attrs.href !== "string" || isSafeUrl(m.attrs.href));
  return n.isText ? n.mark(marks) : n.type.create(safeProps(n.type.name, n.attrs), safeNodes(n.content), marks);
}));
/** Lo que el editor convierte por su cuenta (Markdown, HTML con archivos, algo soltado) no pasa por `sanitizeHtml`: se revisa ya convertido. */
export const safePasteExtension = () => {
  let moving = false; // arrastrar algo dentro de la página lo mueve: no debe perder nada
  return createExtension({
    key: "vnSafePaste",
    prosemirrorPlugins: [new Plugin({ key: new PluginKey("vnSafePaste"), props: {
      handleDOMEvents: { drop: (view) => { moving = !!view.dragging; queueMicrotask(() => { moving = false; }); return false; } },
      transformPasted: (s) => (moving ? s : new Slice(safeNodes(s.content), s.openStart, s.openEnd)),
    } })],
  });
};

function cleanInline(editor: LooseEditor, items: InlineJson[]): InlineJson[] {
  return items.flatMap((i): InlineJson[] => {
    if (i.type === "text") return [i];
    if (i.type === "link") return isSafeUrl(i.href ?? "") ? [i] : (i.content ?? []);
    const spec = editor.schema.inlineContentSchema[i.type];
    if (!spec) return [];
    const props = cleanProps(i.type, spec.propSchema, i.props ?? {});
    return i.type === "linkMention" && !props.url ? [{ type: "text", text: String(props.title), styles: {} }] : [{ type: i.type, props }];
  });
}

function cleanBlock(editor: LooseEditor, b: ClipBlock): ClipBlock[] {
  const spec = editor.schema.blockSchema[b.type];
  if (!spec) return [];
  const props = cleanProps(b.type, spec.propSchema, b.props);
  const table = b.type === "table" ? (b.content as TableJson) : null;
  const content = table ? { ...table, rows: table.rows.map((r) => ({ cells: r.cells.map((c) => ({ ...c, content: cleanInline(editor, c.content) })) })) }
    : Array.isArray(b.content) ? cleanInline(editor, b.content as InlineJson[]) : undefined;
  return [{ type: b.type, props, ...(content ? { content } : {}), children: b.children.flatMap((c) => cleanBlock(editor, c)) }];
}

/**
 * Lee el formato interno. Cualquier página web puede escribirlo, así que se analiza en un documento inerte (no ejecuta ni descarga
 * nada), el esquema del editor descarta lo que no conoce y cada propiedad se valida. `null`: no trae bloques legibles.
 */
export function readClipboard(html: string, editor: LooseEditor): Clip | null {
  if (!html.includes("data-content-type")) return null;
  const body = new DOMParser().parseFromString(html, "text/html").body;
  if (!body.querySelector("[data-content-type]")) return null;
  const root = SchemaParser.fromSchema(editor.pmSchema).parse(body, { preserveWhitespace: "full" }).firstChild;
  const read: OwnBlock[] = [];
  root?.forEach((n) => { read.push(nodeToBlock(n, editor.pmSchema) as never); });
  // El editor no lee de vuelta el color de una tabla, aunque sí lo escribe.
  for (const el of body.querySelectorAll<HTMLElement>('[data-content-type="table"][data-text-color]')) {
    const id = el.closest("[data-id]")?.getAttribute("data-id"), table = flat(read).find((b) => b.id === id);
    if (table) table.props = { ...table.props, textColor: el.dataset.textColor };
  }
  const blocks = read.flatMap((b) => cleanBlock(editor, b)).flatMap((b) => (b.type === "column" ? b.children : [b])); // una columna suelta no existe
  const meta = body.querySelector<HTMLElement>("[data-space-id]");
  return blocks.length ? { blocks, ids: new Set(read.map((b) => b.id)), kind: body.querySelector<HTMLElement>("[data-picked]")?.dataset.picked, spaceId: meta?.dataset.spaceId ?? null } : null;
}
const flat = (blocks: OwnBlock[]): OwnBlock[] => blocks.flatMap((b) => [b, ...flat(b.children as OwnBlock[])]);

// ── Insertar, duplicar y señalar ──────────────────────────────────────────────────────────────────────────────────────

export type Place = { replace: string[]; after: string };

/** Dónde va lo pegado: en lugar de la selección o, sin ella, después del bloque actual (un párrafo vacío se aprovecha). Quita el texto recortado. */
export function placeFor(editor: LooseEditor, copied: ReadonlySet<string>): Place {
  const picked = pickedBlocks(editor);
  if (picked && picked !== "foreign" && (picked.kind === "node" || picked.kind === "whole")) {
    const ids = picked.blocks.map((b) => b.id), after = ids[ids.length - 1]!;
    // Copiar un bloque señalado y pegar enseguida lo repite debajo: reemplazarlo por su propia copia no haría nada.
    return { replace: picked.kind === "node" && copied.has(after) ? [] : ids, after };
  }
  const view = editor.prosemirrorView as EditorView;
  if (view.state.selection instanceof TextSelection && !view.state.selection.empty) view.dispatch(view.state.tr.deleteSelection());
  const block = editor.getTextCursorPosition().block as OwnBlock;
  const blank = block.type === "paragraph" && (block.content as unknown[]).length === 0 && block.children.length === 0;
  return { replace: blank ? [block.id] : [], after: block.id };
}

/** La fila de columnas que contiene al bloque, a cualquier profundidad. */
export const columnsAround = (editor: LooseEditor, id: string): string | null => {
  for (let b = editor.getParentBlock(id); b; b = editor.getParentBlock(b.id)) if (b.type === "columnList") return b.id;
  return null;
};

export function insertClip(editor: LooseEditor, blocks: ClipBlock[], place: Place): void {
  // El documento pudo cambiar mientras se traían datos de otro espacio.
  const last = editor.document[editor.document.length - 1].id as string;
  let after = editor.getBlock(place.after) ? place.after : last, replace = place.replace.filter((id) => editor.getBlock(id));
  const outer = blocks.some((b) => b.type === "columnList") ? columnsAround(editor, after) : null;
  if (outer) { after = outer; replace = []; } // no hay columnas dentro de columnas
  editor.transact(() => {
    const made: { id: string }[] = replace.length ? editor.replaceBlocks(replace, blocks).insertedBlocks : editor.insertBlocks(blocks, after, "after");
    editor.setTextCursorPosition(made[made.length - 1]!.id, "end");
  });
  const end = editor.getTextCursorPosition().block.id as string;
  (editor.prosemirrorView as EditorView).dom.querySelector(`[data-id="${CSS.escape(end)}"]`)?.scrollIntoView?.({ block: "nearest" });
}

const withoutIds = ({ id: _id, children, ...b }: ClipBlock): ClipBlock => ({ ...b, children: children.map(withoutIds) });
export function duplicateBlock(editor: LooseEditor, id: string): void {
  const block = editor.getBlock(id);
  if (block && editor.isEditable) editor.insertBlocks([withoutIds(block)], id, "after");
}

/**
 * Pone la selección del editor donde se ve el cursor. El editor se entera de un clic unos milisegundos después (`selectionchange`);
 * pegar en ese lapso reemplazaría la selección anterior, que suele ser el bloque recién copiado.
 */
export function syncCaret(editor: LooseEditor): void {
  const view = editor.prosemirrorView as EditorView, s = window.getSelection(), { selection, doc, tr } = view.state;
  if (!s?.isCollapsed || !s.anchorNode || !view.dom.contains(s.anchorNode) || elementOf(s.anchorNode)?.closest('[contenteditable="false"]')) return;
  if (!(selection instanceof TextSelection || selection instanceof NodeSelection)) return;
  const pos = view.posAtDOM(s.anchorNode, s.anchorOffset);
  if (doc.resolve(pos).parent.inlineContent && !(selection.empty && selection.from === pos)) view.dispatch(tr.setSelection(TextSelection.create(doc, pos)));
}

/** Señala un bloque entero, tenga o no texto. `editor.setSelection(id, id)` no sirve: lanza si el bloque inicial y el final son el mismo. */
export function selectBlock(editor: LooseEditor, id: string): void {
  const view = editor.prosemirrorView as EditorView;
  view.state.doc.descendants((n, pos) => {
    if (n.attrs.id === id) view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    return n.attrs.id !== id;
  });
}
