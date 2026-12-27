// spec 018 §2 (T-015): copiar → pegar por tipo de bloque, con el editor real de una página.
// Solo comportamiento observable: se dispara el evento `copy` del editor y se pega el portapapeles resultante.
import { describe, it, expect, vi } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { BlockNoteEditor } from "@blocknote/core";
import { ToastProvider } from "@vnote/shared/feedback";
import { ThemeProvider, MemoryPreferences } from "@vnote/modules/settings/ui";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { makeController } from "../../session/ui/testSupport/withController";
import { PageEditor } from "./PageEditor";
import { schema } from "./schema";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;
// jsdom no calcula posiciones: ProseMirror y la barra lateral las piden al enfocar o al pegar.
Range.prototype.getClientRects ??= () => [] as never;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
document.elementFromPoint ??= () => null;
// Tampoco trae `ClipboardEvent`, que ProseMirror crea por su cuenta al insertar HTML.
globalThis.ClipboardEvent ??= class extends Event {
  readonly clipboardData: DataTransfer | null;
  constructor(type: string, init: ClipboardEventInit = {}) { super(type, init); this.clipboardData = init.clipboardData ?? null; }
} as never;

type Json = { id?: string; type: string; props?: Record<string, unknown>; content?: unknown; children?: Json[] };
type Editor = { document: Json[]; prosemirrorView: EditorView; replaceBlocks(a: Json[], b: Json[]): void; getBlock(id: string): Json | undefined };

/** Portapapeles de prueba: jsdom no trae `DataTransfer` ni `ClipboardEvent`. */
class Clipboard {
  private data = new Map<string, string>();
  files: File[] = [];
  items: unknown[] = [];
  constructor(init: Record<string, string> = {}) { for (const [k, v] of Object.entries(init)) this.data.set(k, v); }
  get types() { return [...this.data.keys()]; }
  setData(type: string, value: string) { this.data.set(type, value); }
  getData(type: string) { return this.data.get(type) ?? ""; }
  clearData() { this.data.clear(); }
}

async function mount(blocks: Json[]): Promise<Editor> {
  const created = vi.spyOn(BlockNoteEditor, "create");
  const { controller } = await makeController();
  const r = await controller.createPage(null, "Copias");
  if (!r.ok) throw new Error("no se creó la página");
  await controller.openDocument(r.value.id);
  await renderWithI18n(<ThemeProvider preferences={new MemoryPreferences()}><ToastProvider><PageEditor controller={controller} pageId={r.value.id} /></ToastProvider></ThemeProvider>);
  await waitFor(() => expect(document.querySelector(".bn-editor")).not.toBeNull(), { timeout: 8000 });
  const editor = created.mock.results.at(-1)!.value as Editor;
  created.mockRestore();
  await act(async () => { editor.replaceBlocks(editor.document, blocks); });
  return editor;
}

const plain = (b: Json): Json => ({ type: b.type, props: { ...b.props }, content: b.content, children: (b.children ?? []).map(plain) });
const flat = (bs: Json[]): Json[] => bs.flatMap((b) => [b, ...flat(b.children ?? [])]);
const text = (b: Json) => JSON.stringify(b.content ?? "");
const emptyParagraph = (b: Json) => b.type === "paragraph" && Array.isArray(b.content) && b.content.length === 0;
const byText = (e: Editor, t: string) => flat(e.document).find((b) => text(b).includes(t))!;

function posOf(e: Editor, id: string): number {
  let at = -1;
  e.prosemirrorView.state.doc.descendants((n, p) => { if (at < 0 && n.attrs.id === id) at = p; });
  if (at < 0) throw new Error(`sin bloque ${id}`);
  return at;
}
/** Selección del bloque entero, como la deja el asa. */
const selectBlock = (e: Editor, id: string) => act(async () => { const { state } = e.prosemirrorView; e.prosemirrorView.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, posOf(e, id)))); });
/** Selección de texto dentro de un bloque; `from`/`to` son desplazamientos en su texto. */
function textRange(e: Editor, t: string, from: number, to = from, end = t): Promise<void> {
  const start = (needle: string) => { let at = -1; e.prosemirrorView.state.doc.descendants((n, p) => { if (at < 0 && n.isText && n.text!.includes(needle)) at = p + n.text!.indexOf(needle); }); if (at < 0) throw new Error(`sin texto ${needle}`); return at; };
  return act(async () => { const { state } = e.prosemirrorView; e.prosemirrorView.dispatch(state.tr.setSelection(TextSelection.create(state.doc, start(t) + from, start(end) + to))); });
}
/** Dispara el evento real y devuelve las excepciones que escaparon del manejador (en el navegador, un fallo mudo). */
async function fire(e: Editor, type: "copy" | "paste", data: Clipboard): Promise<string[]> {
  const escaped: string[] = [];
  const onError = (ev: ErrorEvent) => { ev.preventDefault(); escaped.push(ev.message); };
  window.addEventListener("error", onError);
  await act(async () => { e.prosemirrorView.dom.dispatchEvent(new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data as never })); });
  window.removeEventListener("error", onError);
  return escaped;
}
const copy = async (e: Editor) => { const c = new Clipboard(); await fire(e, "copy", c); return c; };
/** Pega y devuelve los bloques de primer nivel que no estaban antes. */
async function pasteNew(e: Editor, data: Clipboard): Promise<Json[]> {
  const before = new Set(flat(e.document).map((b) => b.id));
  expect(await fire(e, "paste", data)).toEqual([]);
  const fresh = () => e.document.filter((b) => !before.has(b.id) && !emptyParagraph(b));
  // El pegado puede ser asíncrono (validación); si en un segundo no llega nada, se compara lo que haya.
  await waitFor(() => expect(fresh().length).toBeGreaterThan(0), { timeout: 1000 }).catch(() => {});
  return fresh();
}

const para = (t: string): Json => ({ type: "paragraph", content: t });
const TARGET = "destino";
const base = { backgroundColor: "yellow", textColor: "red" };
const aligned = { ...base, textAlignment: "center" };
const nasty = `a "b" <c> & 'd'\nñ → €`; // comillas, etiquetas, entidades, salto y Unicode: lo que rompe un atributo mal escapado
const SPEC = JSON.stringify({ v: 1, type: "bar", table: { columns: ["Mes", "Ventas <b>"], rows: [["ene", 3], ["feb", 5]] }, mapping: { x: 0, y: [1] }, style: { title: 'Ventas "2026"' } });

/** Un caso por tipo de bloque, con todas sus propiedades distintas de las de serie. `text`: lo que debe leerse en `text/plain`. */
const CASES: Record<string, { block: Json; text?: string[] }> = {
  paragraph: { block: { type: "paragraph", props: aligned, content: [{ type: "text", text: "Uno ", styles: {} }, { type: "text", text: "fuerte", styles: { bold: true, italic: true } }] }, text: ["Uno ", "fuerte"] },
  heading: { block: { type: "heading", props: { ...aligned, level: 3, isToggleable: true }, content: "Tema", children: [para("dentro del tema")] }, text: ["Tema", "dentro del tema"] },
  quote: { block: { type: "quote", props: base, content: "Cita célebre" }, text: ["Cita célebre"] },
  bulletListItem: { block: { type: "bulletListItem", props: aligned, content: "Viñeta", children: [{ type: "bulletListItem", content: "Subviñeta" }] }, text: ["Viñeta", "Subviñeta"] },
  numberedListItem: { block: { type: "numberedListItem", props: { ...aligned, start: 4 }, content: "Cuarto" }, text: ["Cuarto"] },
  checkListItem: { block: { type: "checkListItem", props: { ...aligned, checked: true }, content: "Hecho" }, text: ["Hecho"] },
  toggleListItem: { block: { type: "toggleListItem", props: aligned, content: "Plegable", children: [para("oculto")] }, text: ["Plegable", "oculto"] },
  table: { block: { type: "table", props: { textColor: "blue" }, content: { type: "tableContent", columnWidths: [120, 200], headerRows: 1, rows: [{ cells: ["Mes", "Total"] }, { cells: ["ene", "3"] }] } }, text: ["Mes", "Total", "ene", "3"] },
  codeBlock: { block: { type: "codeBlock", props: { language: "typescript", file: "suma.ts", hidden: true }, content: "if (a < b) {\n  suma(a);\n}" }, text: ["if (a < b) {\n  suma(a);\n}"] },
  image: { block: { type: "image", props: { url: "https://x.test/a.png", name: "a.png", caption: "Mapa", showPreview: false, previewWidth: 321, wrap: "left", textAlignment: "right", backgroundColor: "yellow" } }, text: ["Mapa"] },
  video: { block: { type: "video", props: { url: "https://x.test/a.mp4", name: "a.mp4", caption: "Clase", showPreview: false, previewWidth: 321, textAlignment: "right", backgroundColor: "yellow" } }, text: ["Clase"] },
  audio: { block: { type: "audio", props: { url: "https://x.test/a.mp3", name: "a.mp3", caption: "Entrevista", showPreview: false, backgroundColor: "yellow" } }, text: ["Entrevista"] },
  file: { block: { type: "file", props: { url: "https://x.test/a.pdf", name: "a.pdf", caption: "Apuntes", backgroundColor: "yellow" } }, text: ["Apuntes"] },
  divider: { block: { type: "divider" } },
  equation: { block: { type: "equation", props: { formula: "a < b \\\\ \\text{\"x\"} & c" } }, text: ["a < b \\\\ \\text{\"x\"} & c"] },
  mermaid: { block: { type: "mermaid", props: { code: "graph TD;\nA-->B" } }, text: ["graph TD;\nA-->B"] },
  flashcard: { block: { type: "flashcard", props: { front: `¿Qué? ${nasty}`, back: "Respuesta", due: "2026-12-30", interval: 3, ease: 2.1, reps: 2, last: "2026-12-20", lapses: 1, reviews: 4, days: "2026-12-20" } }, text: ["¿Qué?", "Respuesta"] },
  callout: { block: { type: "callout", props: { variant: "danger" }, content: [{ type: "text", text: "Cuidado", styles: { bold: true } }], children: [para("detalle")] }, text: ["Cuidado", "detalle"] },
  linkCard: { block: { type: "linkCard", props: { url: "https://x.test/nota", title: "Nota", description: nasty, image: "https://x.test/i.png" } }, text: ["Nota", "https://x.test/nota"] },
  embed: { block: { type: "embed", props: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" } }, text: ["https://www.youtube.com/watch?v=dQw4w9WgXcQ"] },
  task: { block: { type: "task", props: { checked: true, due: "2026-12-30", remindAt: "2026-12-29T08:30", recurrence: JSON.stringify({ freq: "weekly", interval: 2 }), durationMin: "45" }, content: "Entregar" }, text: ["Entregar"] },
  databaseView: { block: { type: "databaseView", props: { databaseId: "base-1", viewId: "vista-2" } } },
  diagram: { block: { type: "diagram", props: { data: JSON.stringify({ v: 1, nodes: [], edges: [], nota: nasty }) } } },
  chart: { block: { type: "chart", props: { data: SPEC } } },
  mindmap: { block: { type: "mindmap", props: { data: JSON.stringify({ nota: nasty }) } } },
  orgchart: { block: { type: "orgchart", props: { data: JSON.stringify({ nota: nasty }) } } },
  timeline: { block: { type: "timeline", props: { data: JSON.stringify({ events: [{ id: "e1", date: "2026-01-02", title: nasty }] }) } } },
  matrix: { block: { type: "matrix", props: { data: JSON.stringify({ rows: [{ id: "r", title: nasty }], cols: [{ id: "c", title: "Urgente" }], items: [] }) } } },
  toc: { block: { type: "toc" } },
  gallery: { block: { type: "gallery", props: { images: JSON.stringify([{ url: "https://x.test/a.png", caption: nasty }]), layout: "carousel", mosaicStyle: "masonry", fit: "contain", rowHeight: "large" } } },
  // `column` solo existe dentro de `columnList`: este caso cubre los dos.
  columnList: { block: { type: "columnList", children: [{ type: "column", props: { width: 30.5 }, children: [para("izquierda"), { type: "callout", props: { variant: "success" }, content: "aviso" }] }, { type: "column", props: { width: 69.5 }, children: [{ type: "mermaid", props: { code: "graph TD" } }] }] }, text: ["izquierda", "aviso"] },
};

/** Rótulos de controles que no son contenido de la persona (menús, campos y ayudas de los bloques). */
const UI_TEXT = /weblinks\.|Fecha límite|Press enter|\.react-flow|Agregar título|Añadir imágenes|Próximo repaso|Reordenar|PeligroCuidado|Éxitoaviso/;

const INLINE: Record<string, unknown[]> = {
  mention: [{ type: "mention", props: { pageId: "pag-1", title: 'Física "II"' } }],
  linkMention: [{ type: "linkMention", props: { url: "https://x.test/?a=1&b=2", title: "Sitio <x>" } }],
  math: [{ type: "math", props: { formula: "a < b & \\frac{1}{2}" } }],
  shortcut: [{ type: "shortcut", props: { keys: "Ctrl+Shift+K" } }],
  link: [{ type: "link", href: "https://x.test/a?b=1&c=2", content: [{ type: "text", text: "liga", styles: { bold: true } }] }],
};
const STYLES: Record<string, Record<string, unknown>> = {
  "negrita, cursiva, tachado, subrayado y código": { bold: true, italic: true, strike: true, underline: true },
  código: { code: true },
  colores: { textColor: "red", backgroundColor: "yellow" },
  underlineStyle: { underlineStyle: "marker:green" },
  comment: { comment: "hilo-1" },
};

async function roundtrip(block: Json) {
  const e = await mount([block, para(TARGET)]);
  const source = e.document[0]!;
  const original = plain(source);
  await selectBlock(e, source.id!);
  const data = await copy(e);
  await textRange(e, TARGET, TARGET.length);
  const pasted = await pasteNew(e, data);
  return { e, data, source, original, pasted };
}

describe("la matriz cubre el esquema", () => {
  it("hay un caso por cada tipo de bloque", () => {
    expect([...Object.keys(CASES), "column"].sort()).toEqual(Object.keys(schema.blockSchema).sort());
  });
  it("y cada propiedad se prueba con un valor distinto del de serie", () => {
    const same = Object.entries(CASES).flatMap(([type, { block }]) => {
      const spec = (schema.blockSchema as Record<string, { propSchema: Record<string, { default?: unknown }> }>)[type]!.propSchema;
      return Object.entries(spec).filter(([k, v]) => block.props?.[k] === undefined || block.props[k] === v.default).map(([k]) => `${type}.${k}`);
    });
    expect(same).toEqual([]);
  });
});

describe.each(Object.entries(CASES))("%s", (_type, c) => {
  it("copiar llena los tres formatos del portapapeles (RF-19)", async () => {
    const e = await mount([c.block, para(TARGET)]);
    await selectBlock(e, e.document[0]!.id!);
    const data = await copy(e);
    expect(data.types).toEqual(expect.arrayContaining(["blocknote/html", "text/html", "text/plain"]));
    expect(data.getData("blocknote/html")).toContain(`data-content-type="${c.block.type === "columnList" ? "callout" : c.block.type}"`);
  });
  it("pegado en la app queda idéntico (RF-20)", async () => {
    const { e, source, original, pasted } = await roundtrip(c.block);
    expect(pasted.map(plain)).toEqual([original]);
    expect(plain(e.getBlock(source.id!)!)).toEqual(original); // el original no cambia
    const ids = flat(e.document).map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length); // cada copia estrena identificador
  });
  it("fuera de la app llega texto legible y HTML sin controles de la app (RF-22)", async () => {
    const e = await mount([c.block, para(TARGET)]);
    await selectBlock(e, e.document[0]!.id!);
    const data = await copy(e);
    for (const t of c.text ?? []) expect(data.getData("text/plain")).toContain(t);
    expect(data.getData("text/plain")).not.toMatch(UI_TEXT);
    expect(data.getData("text/html")).not.toMatch(/<(button|select|textarea|dialog)\b|contenteditable|role="toolbar"/i);
  });
});

it("fuera de la app el HTML conserva negritas, ligas, listas anidadas, tablas e imágenes (RF-22)", async () => {
  const e = await mount([
    { type: "paragraph", content: [{ type: "text", text: "Uno", styles: { bold: true } }, { type: "link", href: "https://x.test/", content: "liga" }] },
    { type: "bulletListItem", content: "viñeta", children: [{ type: "bulletListItem", content: "sub" }] },
    { type: "table", content: { type: "tableContent", headerRows: 1, rows: [{ cells: ["Mes", "Total"] }, { cells: ["ene", "3"] }] } },
    { type: "image", props: { url: "https://x.test/a.png", caption: "Mapa" } },
    { type: "image", props: { url: `asset:${"a".repeat(64)}`, name: "foto.png" } },
    { type: "heading", props: { level: 2 }, content: "Final" },
  ]);
  await textRange(e, "Uno", 0, "Final".length, "Final");
  const html = (await copy(e)).getData("text/html");
  for (const part of ["<strong>Uno</strong>", '<a href="https://x.test/">liga</a>', "<ul><li>viñeta<ul><li>sub</li></ul></li></ul>", "<th>Mes</th>", "<td>3</td>", '<img src="https://x.test/a.png"', "<h2>Final</h2>"]) expect(html).toContain(part);
  expect(html).not.toContain("asset:"); // fuera de la app nadie puede abrirlo
});

describe("contenido en línea y estilos (RF-20)", () => {
  it.each(Object.entries(INLINE))("%s sobrevive dentro de un párrafo", async (_name, inline) => {
    const { original, pasted } = await roundtrip({ type: "paragraph", content: [{ type: "text", text: "ver ", styles: {} }, ...inline, { type: "text", text: " fin", styles: {} }] });
    expect(pasted.map(plain)).toEqual([original]);
  });
  it.each(Object.entries(STYLES))("estilo %s", async (_name, styles) => {
    const { original, pasted } = await roundtrip({ type: "paragraph", content: [{ type: "text", text: "ver ", styles: {} }, { type: "text", text: "esto", styles }] });
    expect(pasted.map(plain)).toEqual([original]);
  });
  it("un bloque cuyo único texto es una URL se pega como bloque, no como liga suelta", async () => {
    const { original, pasted } = await roundtrip({ type: "quote", content: [{ type: "link", href: "https://x.test/a", content: "https://x.test/a" }] });
    expect(pasted.map(plain)).toEqual([original]);
  });
  it("copiar un trozo de texto y pegarlo a mitad de otro sigue siendo texto en línea", async () => {
    const e = await mount([{ type: "paragraph", content: [{ type: "text", text: "Hola mundo", styles: { bold: true } }] }, para(TARGET)]);
    await textRange(e, "Hola mundo", 5, 10);
    const data = await copy(e);
    expect(data.getData("text/plain").trim()).toBe("mundo");
    await textRange(e, TARGET, 3);
    await fire(e, "paste", data);
    await waitFor(() => expect(e.document.filter((b) => !emptyParagraph(b)).map((b) => b.content)).toEqual([
      [{ type: "text", text: "Hola mundo", styles: { bold: true } }],
      [{ type: "text", text: "des", styles: {} }, { type: "text", text: "mundo", styles: { bold: true } }, { type: "text", text: "tino", styles: {} }],
    ]));
  });
});

describe("varios bloques con sus hijos (RF-25)", () => {
  it("se pegan en orden y con su jerarquía", async () => {
    const e = await mount([
      { type: "heading", props: { level: 2 }, content: "Primero" },
      { type: "mermaid", props: { code: "graph TD" } },
      { type: "toggleListItem", content: "Plegable", children: [{ type: "callout", props: { variant: "warning" }, content: "hijo", children: [para("nieto")] }] },
      para("Último"),
      para(TARGET),
    ]);
    const originals = e.document.slice(0, 4).map(plain);
    await textRange(e, "Primero", 0, "Último".length, "Último");
    const data = await copy(e);
    await textRange(e, TARGET, TARGET.length);
    expect((await pasteNew(e, data)).map(plain)).toEqual(originals);
  });
});

describe("posición del pegado y avisos (RF-28, RF-23)", () => {
  const callout: Json = { type: "callout", props: { variant: "danger" }, content: "Cuidado" };
  const summary = (e: Editor) => e.document.filter((b) => !emptyParagraph(b)).map((b) => `${b.type}:${flat([b]).map((x) => (x.content as { text: string }[]).map((c) => c.text).join("")).join("|")}`);
  /** Avisos visibles, sin contar los de otras partes de la página. */
  const notices = () => [...document.querySelectorAll('[role="status"], [role="alert"]')].map((n) => n.textContent ?? "").filter((t) => /copi|peg|portapapeles/i.test(t));

  it("con el cursor a mitad de un bloque, pega después de él sin partirlo", async () => {
    const e = await mount([callout, para("primero"), para("segundo")]);
    await selectBlock(e, e.document[0]!.id!);
    const data = await copy(e);
    await textRange(e, "primero", 3);
    await pasteNew(e, data);
    expect(summary(e)).toEqual(["callout:Cuidado", "paragraph:primero", "callout:Cuidado", "paragraph:segundo"]);
  });
  it("con un bloque seleccionado, lo reemplaza", async () => {
    const e = await mount([callout, para("primero"), para("segundo")]);
    await selectBlock(e, e.document[0]!.id!);
    const data = await copy(e);
    await selectBlock(e, byText(e, "primero").id!);
    await pasteNew(e, data);
    expect(summary(e)).toEqual(["callout:Cuidado", "callout:Cuidado", "paragraph:segundo"]);
  });
  it("copiar un bloque avisa «Copiado»", async () => {
    const e = await mount([callout, para(TARGET)]);
    await selectBlock(e, e.document[0]!.id!);
    await copy(e);
    await waitFor(() => expect(notices().some((t) => t.includes("Copiado"))).toBe(true));
  });
  it("si el portapapeles rechaza la copia, avisa y no dice «Copiado»", async () => {
    const e = await mount([callout, para(TARGET)]);
    await selectBlock(e, e.document[0]!.id!);
    const data = new Clipboard();
    data.setData = () => { throw new Error("sin permiso"); };
    expect(await fire(e, "copy", data)).toEqual([]);
    await waitFor(() => expect(notices()).not.toEqual([]));
    expect(notices().some((t) => t.includes("Copiado"))).toBe(false);
  });
  it("si el portapapeles no se puede leer al pegar, avisa", async () => {
    const e = await mount([para(TARGET)]);
    await textRange(e, TARGET, 0);
    const data = new Clipboard();
    data.getData = () => { throw new Error("sin permiso"); };
    expect(await fire(e, "paste", data)).toEqual([]);
    await waitFor(() => expect(notices()).not.toEqual([]));
    expect(e.document.filter((b) => !emptyParagraph(b)).length).toBe(1);
  });
});

/** Un bloque en el formato interno del editor, como lo escribe la copia. */
const internal = (type: string, attrs: string, inline = "") => `<div class="bn-block-outer" data-node-type="blockOuter" data-id="h-${type}"><div class="bn-block" data-node-type="blockContainer" data-id="h-${type}"><div class="bn-block-content" data-content-type="${type}" ${attrs}>${inline}</div></div></div>`;
const wrap = (inner: string) => `<div class="bn-block-group" data-node-type="blockGroup">${inner}</div>`;
const SAFE = internal("callout", 'data-variant="success"', '<p class="bn-inline-content">inofensivo</p>');
const DANGER = /javascript:|vbscript:|data:text\/html|<script|onerror|onload|onclick|srcdoc/i;

describe("HTML hostil (RF-21)", () => {
  /** Pega `html` en el formato dado y devuelve el documento resultante, tras comprobar que nada peligroso llegó al DOM. */
  async function attack(format: "blocknote/html" | "text/html", html: string, extra: Record<string, string> = {}) {
    const e = await mount([para(TARGET)]);
    await textRange(e, TARGET, TARGET.length);
    const pwned = vi.fn();
    (window as unknown as { pwned: () => void }).pwned = pwned;
    const pasted = await pasteNew(e, new Clipboard({ "text/plain": "inofensivo", ...extra, [format]: html }));
    const dom = e.prosemirrorView.dom;
    expect(pwned).not.toHaveBeenCalled();
    expect(dom.querySelector("script, object, [srcdoc], [onerror], [onload], [onclick]")).toBeNull();
    expect([...dom.querySelectorAll("[href], [src]")].map((n) => n.getAttribute("href") ?? n.getAttribute("src")).filter((u) => DANGER.test(u ?? ""))).toEqual([]);
    return { e, pasted, json: JSON.stringify(e.document) };
  }
  const safeArrived = (e: Editor) => expect(flat(e.document).find((b) => b.type === "callout")?.props).toEqual({ variant: "success" });

  const INTERNAL: Record<string, string> = {
    "script suelto": "<script>pwned()</script>",
    "atributos de evento": '<img src="x" onerror="pwned()"><p onclick="pwned()">z</p>',
    "iframe ajeno": '<iframe srcdoc="<script>parent.pwned()</script>" src="https://evil.test/"></iframe>',
    "javascript: en imagen": internal("image", 'data-url="javascript:pwned()" data-name="x"'),
    "javascript: en tarjeta de liga": internal("linkCard", 'data-url="javascript:pwned()" data-title="x" data-image="javascript:pwned()"'),
    "javascript: en incrustado": internal("embed", 'data-url="javascript:pwned()"'),
    "javascript: en archivo": internal("file", 'data-url="javascript:pwned()" data-name="x"'),
    "data:text/html en video": internal("video", 'data-url="data:text/html,x"'),
    "javascript: en una galería": internal("gallery", 'data-images="[{&quot;url&quot;:&quot;javascript:pwned()&quot;},{&quot;url&quot;:&quot;https://x.test/a.png&quot;}]"'),
    "javascript: en un enlace": internal("paragraph", "", '<p class="bn-inline-content"><a href="javascript:pwned()">z</a></p>'),
    "javascript: en una mención de liga": internal("paragraph", "", '<p class="bn-inline-content"><span data-inline-content-type="linkMention" data-url="javascript:pwned()" data-title="z"></span></p>'),
    "javascript: con tabulador y mayúsculas": internal("linkCard", 'data-url="JaVa&#9;ScRiPt:pwned()" data-title="x"'),
  };
  // Con y sin `text/html` al lado: hoy cada caso toma un camino distinto en `pasteHandler`.
  it.each(Object.entries(INTERNAL))("blocknote/html con %s: se descarta lo peligroso y se conserva lo demás", async (_name, bad) => {
    for (const extra of [{}, { "text/html": "<p>inofensivo</p>" }] as Record<string, string>[]) {
      const { e, json } = await attack("blocknote/html", wrap(bad + SAFE), extra);
      expect(json.replace(/\\t|\s/g, "")).not.toMatch(DANGER);
      safeArrived(e);
      cleanup();
    }
  });
  it("blocknote/html con un tipo de bloque desconocido: se ignora y se conserva lo demás", async () => {
    const { e, pasted } = await attack("blocknote/html", wrap(internal("bomba", 'data-carga="1"') + SAFE), { "text/html": "<p>inofensivo</p>" });
    const known = new Set(Object.keys(schema.blockSchema));
    expect(pasted.every((b) => known.has(b.type))).toBe(true);
    safeArrived(e);
  });
  it("blocknote/html con propiedades desconocidas o fuera de rango: vuelven a su valor de serie", async () => {
    const { e } = await attack("blocknote/html", wrap(
      internal("callout", 'data-variant="explosivo" data-admin="1"', '<p class="bn-inline-content">fuera de rango</p>')
      + internal("heading", 'data-level="99"', '<h1 class="bn-inline-content">nivel</h1>')
      + internal("image", 'data-url="https://x.test/a.png" data-wrap="arriba" data-preview-width="ancho"')
      + SAFE), { "text/html": "<p>inofensivo</p>" });
    const all = flat(e.document);
    expect(byText(e, "fuera de rango")).toMatchObject({ type: "callout", props: { variant: "info" } });
    expect(byText(e, "fuera de rango").props).not.toHaveProperty("admin");
    expect([1, 2, 3, 4, 5, 6]).toContain(byText(e, "nivel").props!.level);
    const image = all.find((b) => b.type === "image")!;
    expect(image.props).toMatchObject({ url: "https://x.test/a.png", wrap: "none" });
    expect(Number.isNaN(image.props!.previewWidth)).toBe(false);
  });
  it("blocknote/html ilegible: cae en el HTML saneado y el documento queda intacto", async () => {
    const { json } = await attack("blocknote/html", '<<<div data-content-type="', { "text/html": "<p>inofensivo</p>" });
    expect(json).toContain("inofensivo");
    expect(json).toContain(TARGET);
  });
  // Sin bloques reconocibles, o con un archivo al lado, el pegado no debe acabar en el manejador de serie con el formato interno sin validar.
  it.each(Object.entries({
    archivo: '<embed src="javascript:pwned()">',
    video: '<video src="javascript:pwned()"></video>',
    imagen: '<img src="javascript:pwned()">',
  }))("blocknote/html sin bloques y sin text/html: %s con javascript: no llega al documento", async (_name, html) => {
    const { json } = await attack("blocknote/html", html);
    expect(json).not.toMatch(DANGER);
  });
  it("blocknote/html acompañado de un archivo: también se valida", async () => {
    const e = await mount([para(TARGET)]);
    await textRange(e, TARGET, TARGET.length);
    const data = new Clipboard({ "blocknote/html": wrap(internal("file", 'data-url="javascript:pwned()" data-name="x"')), "text/html": "<p>inofensivo</p>" });
    data.files = [new File(["x"], "a.txt")];
    await pasteNew(e, data);
    expect(JSON.stringify(e.document)).not.toMatch(DANGER);
  });
  // Lo que se delega en el editor (Markdown, o HTML con un archivo al lado) no pasa por `sanitizeHtml`.
  const MEDIA = '<embed src="javascript:pwned()"><video src="javascript:pwned()"></video><img src="javascript:pwned()"><p>inofensivo</p>';
  it.each<[string, Record<string, string>, File[]?]>([
    ["HTML con un archivo", { "text/html": MEDIA }, [new File(["x"], "a.png", { type: "image/png" })]],
    ["texto con Markdown", { "text/plain": `# inofensivo\n\n![x](javascript:pwned())\n\n[z](javascript:pwned())\n\n${MEDIA}` }],
    ["texto con una sola etiqueta", { "text/plain": '<embed src="javascript:pwned()"><p>inofensivo</p>' }],
    ["text/markdown", { "text/markdown": `![x](javascript:pwned())\n\ninofensivo\n\n${MEDIA}`, "text/plain": "inofensivo" }],
    ["una galería escrita en Markdown", { "text/plain": `# inofensivo\n\n${internal("gallery", 'data-images="[{&quot;url&quot;:&quot;javascript:pwned()&quot;}]"')}` }],
  ])("%s: ninguna dirección peligrosa llega a un bloque", async (_name, formats, files = []) => {
    const e = await mount([para(TARGET)]);
    await textRange(e, TARGET, TARGET.length);
    const data = new Clipboard(formats);
    data.files = files;
    await pasteNew(e, data);
    const unsafe = flat(e.document).flatMap((b) => [b.props?.url, b.props?.images, ...(Array.isArray(b.content) ? b.content.map((i: { href?: string }) => i.href) : [])]).filter((u) => DANGER.test(String(u)));
    expect(unsafe).toEqual([]);
    expect(JSON.stringify(e.document)).toContain("inofensivo");
  });
  it("Markdown pegado conserva imágenes, ligas y listas legítimas", async () => {
    const e = await mount([para(TARGET)]);
    await textRange(e, TARGET, TARGET.length);
    await pasteNew(e, new Clipboard({ "text/plain": "# Tema\n\n![x](https://x.test/a.png)\n\n[liga](https://x.test/b)\n\n- [x] hecho" }));
    const json = JSON.stringify(e.document);
    expect(flat(e.document).find((b) => b.type === "image")?.props?.url).toBe("https://x.test/a.png");
    expect(json).toContain('"href":"https://x.test/b"');
    expect(flat(e.document).find((b) => b.type === "checkListItem")?.props?.checked).toBe(true);
  });
  it("un texto que solo habla de código peligroso no se altera al copiar y pegar", async () => {
    const { original, pasted } = await roundtrip({ type: "codeBlock", props: { language: "html" }, content: '<script>alert("javascript:")</script>\n<img onerror=x>' });
    expect(pasted.map(plain)).toEqual([original]);
  });
  it("text/html externo: se bloquea lo peligroso y se conserva el formato", async () => {
    const { json } = await attack("text/html", '<p><b>negrita</b></p><script>pwned()</script><img src="x" onerror="pwned()"><iframe src="https://evil.test"></iframe><a href="javascript:pwned()">liga</a><p onclick="pwned()">fin</p><table><tr><td>celda</td></tr></table>');
    expect(json).not.toMatch(DANGER);
    expect(json).toMatch(/"text":"negrita","styles":\{"bold":true\}/);
    expect(json).toContain("celda");
  });
  it("text/html externo no puede hacerse pasar por el formato interno", async () => {
    const { json } = await attack("text/html", wrap(internal("linkCard", 'data-url="javascript:pwned()" data-title="x"') + "<p>inofensivo</p>"));
    expect(json).not.toMatch(DANGER);
    expect(json).toContain("inofensivo");
  });
});
