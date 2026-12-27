// Spec 018 §2: cortar, duplicar, selección parcial, página bloqueada y destinos especiales. La ida y vuelta por tipo está en clipboardRoundtrip.
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { BlockNoteEditor } from "@blocknote/core";
import { ToastProvider } from "@vnote/shared/feedback";
import { MemoryPreferences, ThemeProvider } from "@vnote/modules/settings/ui";
import type { Block } from "@vnote/modules/content";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { makeController } from "../../session/ui/testSupport/withController";
import { duplicateBlock, plainText, selectBlock } from "./blockClipboard";
import type { LooseEditor } from "./looseEditor";
import { PageEditor } from "./PageEditor";
import { useBlockClipboard } from "./useBlockClipboard";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;
Range.prototype.getClientRects ??= () => [] as never;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
document.elementFromPoint ??= () => null;
globalThis.ClipboardEvent ??= class extends Event {
  readonly clipboardData: DataTransfer | null;
  constructor(type: string, init: ClipboardEventInit = {}) { super(type, init); this.clipboardData = init.clipboardData ?? null; }
} as never;

class Clipboard {
  private data = new Map<string, string>();
  files: File[] = [];
  items: unknown[] = [];
  get types() { return [...this.data.keys()]; }
  setData(type: string, value: string) { this.data.set(type, value); }
  getData(type: string) { return this.data.get(type) ?? ""; }
  clearData() { this.data.clear(); }
}
const para = (content: unknown, children: unknown[] = []) => ({ type: "paragraph", content, children });
const mermaid = { type: "mermaid", props: { code: "graph TD" } };

async function mount(blocks: unknown[], locked = false): Promise<LooseEditor> {
  const created = vi.spyOn(BlockNoteEditor, "create");
  const { controller } = await makeController();
  const page = await controller.createPage(null, "Copias");
  if (!page.ok) throw new Error("no se creó la página");
  if (locked) await controller.setPageProps(page.value.id, { locked: true });
  await renderWithI18n(<ThemeProvider preferences={new MemoryPreferences()}><ToastProvider><PageEditor controller={controller} pageId={page.value.id} /></ToastProvider></ThemeProvider>);
  await waitFor(() => expect(document.querySelector(".bn-editor")).not.toBeNull(), { timeout: 8000 });
  const editor = created.mock.results.at(-1)!.value as LooseEditor;
  created.mockRestore();
  await act(async () => { editor.replaceBlocks(editor.document, blocks); });
  return editor;
}
const at = (e: LooseEditor, text: string): number => { let pos = -1; e.prosemirrorView.state.doc.descendants((n: { isText: boolean; text?: string }, p: number) => { if (pos < 0 && n.isText && n.text!.includes(text)) pos = p + n.text!.indexOf(text); }); return pos; };
const select = (e: LooseEditor, from: number, to = from) => act(async () => { const v = e.prosemirrorView; v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, from, to))); });
const selectNode = (e: LooseEditor, id: string) => act(async () => { const v = e.prosemirrorView; let pos = -1; v.state.doc.descendants((n: { attrs: { id?: string } }, p: number) => { if (n.attrs.id === id) pos = p; }); v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, pos))); });
const fire = async (e: LooseEditor, type: "copy" | "cut" | "paste", data = new Clipboard()) => { await act(async () => { e.prosemirrorView.dom.dispatchEvent(new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data as never })); }); return data; };
type Json = { type: string; content?: unknown; props: Record<string, unknown>; children: Json[] };
/** Resumen legible del documento, sin los párrafos vacíos. */
const outline = (blocks: Json[]): string[] => blocks.map((b) => { const text = Array.isArray(b.content) ? (b.content as { text?: string; type: string }[]).map((c) => c.text ?? `<${c.type}>`).join("") : ""; const kids = outline(b.children); return `${b.type}${text && `:${text}`}${kids.length ? `(${kids.join(",")})` : ""}`; }).filter((s) => s !== "paragraph");
const notices = () => [...document.querySelectorAll("[data-toast-viewport] [role=status]")].map((n) => n.textContent ?? "").join("|");

describe("cortar", () => {
  it("quita los bloques con sus hijos y el portapapeles los conserva todos", async () => {
    const e = await mount([para("uno", [para("hijo")]), para("dos"), para("tres")]);
    await select(e, at(e, "uno"), at(e, "uno") + 3); // solo el texto del padre: el bloque completo incluye a su hijo
    const data = await fire(e, "cut");
    expect(outline(e.document)).toEqual(["paragraph:dos", "paragraph:tres"]);
    await select(e, at(e, "tres"));
    await fire(e, "paste", data);
    expect(outline(e.document)).toEqual(["paragraph:dos", "paragraph:tres", "paragraph:uno(paragraph:hijo)"]);
  });
  it("si no se pudo escribir en el portapapeles, no se pierde nada y se avisa", async () => {
    const e = await mount([mermaid, para("fin")]);
    await selectNode(e, e.document[0].id);
    const data = new Clipboard();
    data.setData = () => { throw new Error("sin permiso"); };
    await fire(e, "cut", data);
    expect(outline(e.document)).toEqual(["mermaid", "paragraph:fin"]);
    await waitFor(() => expect(notices()).toContain("sigue en su lugar"));
  });
  it("una selección que empieza y termina a medias corta solo lo seleccionado", async () => {
    const e = await mount([para("primero"), mermaid, para("último"), para("fin")]);
    await select(e, at(e, "primero") + 3, at(e, "último") + 3);
    const data = await fire(e, "cut");
    expect(outline(e.document)).toEqual(["paragraph:priimo", "paragraph:fin"]);
    await select(e, at(e, "fin"));
    await fire(e, "paste", data);
    expect(outline(e.document).slice(2)).toEqual(["paragraph:mero", "mermaid", "paragraph:últ"]);
  });
});

it("«Duplicar» repite el bloque con sus hijos debajo y con identificadores nuevos", async () => {
  const e = await mount([para("uno", [mermaid]), para("dos")]);
  await act(async () => { duplicateBlock(e, e.document[0].id); });
  expect(outline(e.document)).toEqual(["paragraph:uno(mermaid)", "paragraph:uno(mermaid)", "paragraph:dos"]);
  expect(e.document[1].id).not.toBe(e.document[0].id);
  expect(e.document[1].children[0].id).not.toBe(e.document[0].children[0].id);
});

it.each([["con texto", 0, ["mermaid", "paragraph:uno"]], ["sin texto", 1, ["mermaid", "paragraph:uno"]]] as const)("un bloque %s se puede señalar entero y mover", async (_n, index, after) => {
  const e = await mount([para("uno"), mermaid]);
  await act(async () => { selectBlock(e, e.document[index].id); if (index === 0) e.moveBlocksDown(); else e.moveBlocksUp(); });
  expect(outline(e.document)).toEqual(after);
});

describe("pegar", () => {
  it("copiar un bloque señalado y pegar enseguida lo repite debajo", async () => {
    const e = await mount([mermaid, para("fin")]);
    await selectNode(e, e.document[0].id);
    await fire(e, "paste", await fire(e, "copy"));
    expect(outline(e.document)).toEqual(["mermaid", "mermaid", "paragraph:fin"]);
  });
  it("manda el cursor que se ve, aunque el editor aún no se haya enterado del clic", async () => {
    const e = await mount([mermaid, para("fin")]);
    await selectNode(e, e.document[0].id);
    const data = await fire(e, "copy");
    const text = [...document.querySelectorAll(".bn-inline-content")].find((n) => n.textContent === "fin")!.firstChild!;
    await act(async () => {
      window.getSelection()!.collapse(text, 3); // el aviso `selectionchange` llega después del pegado
      e.prosemirrorView.dom.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data as never }));
    });
    expect(outline(e.document)).toEqual(["mermaid", "paragraph:fin", "mermaid"]);
  });
  it("un párrafo vacío se aprovecha en lugar de dejarlo encima", async () => {
    const e = await mount([mermaid, para(""), para("fin")]);
    await selectNode(e, e.document[0].id);
    const data = await fire(e, "copy");
    await act(async () => { e.setTextCursorPosition(e.document[1].id); });
    await fire(e, "paste", data);
    expect(e.document.slice(0, 3).map((b: Json) => b.type)).toEqual(["mermaid", "mermaid", "paragraph"]);
    expect(outline(e.document)).toEqual(["mermaid", "mermaid", "paragraph:fin"]);
  });
  it("un trozo de texto con una mención se pega en línea sin perderla y sin avisar", async () => {
    const e = await mount([para(["antes ", { type: "mention", props: { pageId: "p", title: "Física" } }, " después"]), para("destino")]);
    await select(e, at(e, "antes") + 2, at(e, "después") + 3);
    const data = await fire(e, "copy");
    expect(data.getData("text/plain")).toBe("tes Física des");
    await select(e, at(e, "destino") + 3);
    await fire(e, "paste", data);
    expect(outline(e.document)[1]).toBe("paragraph:destes <mention> destino");
    expect(notices()).toBe("");
  });
  it("dentro de un bloque de código entra solo el texto", async () => {
    const e = await mount([para("uno"), para("dos"), { type: "codeBlock", props: { language: "text" }, content: "x = " }]);
    await select(e, at(e, "uno"), at(e, "dos") + 3);
    const data = await fire(e, "copy");
    await select(e, at(e, "x = ") + 4);
    await fire(e, "paste", data);
    expect(outline(e.document)).toEqual(["paragraph:uno", "paragraph:dos", "codeBlock:x = uno\ndos"]);
  });
  it("código copiado de una web entra tal cual en un bloque de código, sin partirlo", async () => {
    const e = await mount([{ type: "codeBlock", props: { language: "text" }, content: "x = " }]);
    await select(e, at(e, "x = ") + 4);
    const data = new Clipboard();
    data.setData("text/html", "<p># uno</p><p>**dos**</p>");
    data.setData("text/plain", "# uno\n**dos**");
    await fire(e, "paste", data);
    expect(outline(e.document)).toEqual(["codeBlock:x = # uno\n**dos**"]);
  });
  it("copiar un bloque de código con su menú y pegar enseguida lo repite debajo, no dentro (RF-20, RF-28)", async () => {
    const e = await mount([{ type: "codeBlock", props: { language: "text" }, content: "x = 1" }, para("fin")]);
    const { result } = renderHook(() => useBlockClipboard(e), { wrapper: ToastProvider });
    const data = new Clipboard();
    document.execCommand = () => e.prosemirrorView.dom.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: data as never }));
    await act(async () => { result.current.copyBlock(e.document[0].id); });
    Reflect.deleteProperty(document, "execCommand");
    await fire(e, "paste", data);
    expect(outline(e.document)).toEqual(["codeBlock:x = 1", "codeBlock:x = 1", "paragraph:fin"]);
  });
  it("una selección que empieza en un bloque de código y acaba en otro se reemplaza por los bloques pegados (RF-28)", async () => {
    const e = await mount([mermaid, { type: "callout", props: { variant: "danger" }, content: "Cuidado" }, { type: "codeBlock", props: { language: "text" }, content: "x = 1" }, para("medio"), para("fin")]);
    await selectNode(e, e.document[1].id);
    const data = await fire(e, "copy");
    await select(e, at(e, "x = 1"), at(e, "medio") + 5);
    await fire(e, "paste", data);
    expect(outline(e.document)).toEqual(["mermaid", "callout:Cuidado", "callout:Cuidado", "paragraph:fin"]);
  });
  it.each([["de la propia página conserva sus ligas", true], ["de fuera pierde las direcciones no admitidas", false]])("lo arrastrado %s (RF-20, RF-21)", async (_name, own) => {
    const e = await mount([para([{ type: "link", href: "zotero://nota", content: "liga" }]), para("fin")]);
    const view = e.prosemirrorView, from = at(e, "liga"), slice = view.state.doc.slice(from, from + 4);
    // jsdom no sitúa el punto donde se suelta: se comprueba lo que el editor recibe durante el evento.
    const { props } = view.state.plugins.find((p: { key: string }) => p.key.startsWith("vnSafePaste"));
    if (own) view.dragging = { slice, move: true };
    props.handleDOMEvents.drop(view);
    expect(JSON.stringify(props.transformPasted(slice))).toEqual(own ? expect.stringContaining("zotero://nota") : expect.not.stringContaining("zotero"));
    await Promise.resolve();
    expect(JSON.stringify(props.transformPasted(slice))).not.toContain("zotero"); // un pegado posterior vuelve a revisarse
    view.dragging = null;
  });
  it("unas columnas pegadas dentro de una columna van después de toda la fila", async () => {
    const e = await mount([{ type: "columnList", children: [{ type: "column", children: [para("izq")] }, { type: "column", children: [para("der")] }] }, para("fin")]);
    await selectNode(e, e.document[0].id);
    const data = await fire(e, "copy");
    await select(e, at(e, "der") + 1);
    await fire(e, "paste", data);
    const row = "columnList(column(paragraph:izq),column(paragraph:der))";
    expect(outline(e.document)).toEqual([row, row, "paragraph:fin"]);
  });
  it("una fila de columnas conserva sus anchos al duplicarla y al cortarla; si pierde una columna, queda a partes iguales (RF-66)", async () => {
    const column = (text: string, width: number) => ({ type: "column", props: { width }, children: [para(text)] });
    const e = await mount([{ type: "columnList", children: [column("a", 50), column("b", 30), column("c", 20)] }, para("fin")]);
    const widths = () => e.document.filter((b: Json) => b.type === "columnList").map((b: Json) => b.children.map((c) => c.props.width));
    await act(async () => { duplicateBlock(e, e.document[0].id); });
    expect(widths()).toEqual([[50, 30, 20], [50, 30, 20]]);
    await selectNode(e, e.document[0].id);
    const data = await fire(e, "cut");
    expect(widths()).toEqual([[50, 30, 20]]);
    await select(e, at(e, "fin"));
    await fire(e, "paste", data);
    expect(widths()).toEqual([[50, 30, 20], [50, 30, 20]]);
    await act(async () => { e.removeBlocks([e.document[0].children[2].id]); });
    expect(widths()).toEqual([[undefined, undefined], [50, 30, 20]]);
  });
});

it("página bloqueada: se puede copiar, pero no cortar, pegar ni duplicar", async () => {
  const e = await mount([mermaid, para("fin")], true);
  const before = outline(e.document);
  await selectNode(e, e.document[0].id);
  expect((await fire(e, "cut")).types).toEqual([]);
  const data = await fire(e, "copy");
  expect(data.types).toContain("blocknote/html");
  await fire(e, "paste", data);
  await act(async () => { duplicateBlock(e, e.document[0].id); });
  expect(outline(e.document)).toEqual(before);
});

it.each([[false, ["paragraph:fin"]], [true, ["mermaid", "paragraph:fin"]]])("«Cortar» del menú con la página bloqueada = %s", async (locked, after) => {
  const e = await mount([mermaid, para("fin")], locked);
  const { result } = renderHook(() => useBlockClipboard(e), { wrapper: ToastProvider });
  const data = new Clipboard();
  document.execCommand = () => e.prosemirrorView.dom.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: data as never }));
  await act(async () => { result.current.copyBlock(e.document[0].id, true); });
  Reflect.deleteProperty(document, "execCommand");
  expect(outline(e.document)).toEqual(after);
  expect(data.types.length > 0).toBe(!locked);
});

describe("arrastrar el ratón sobre un bloque sin texto", () => {
  const drag = async (from: Element, to: Element, dx: number) => {
    const clicked = vi.fn();
    from.addEventListener("click", clicked);
    await act(async () => {
      from.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: 10 }));
      to.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 10 + dx }));
      from.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    return clicked.mock.calls.length;
  };
  const picked = (e: LooseEditor) => { const s = e.prosemirrorView.state.selection; return s instanceof NodeSelection ? (s.node.firstChild ?? s.node).type.name : null; };
  const content = (type: string) => document.querySelector(`.bn-block-content[data-content-type="${type}"]`)!;
  const equation = { type: "equation", props: { formula: "a^2" } };

  it("lo señala entero y no abre su edición", async () => {
    const e = await mount([equation, para("fin")]);
    const button = content("equation").querySelector("button")!;
    expect(await drag(button, button, 40)).toBe(0);
    expect(picked(e)).toBe("equation");
  });
  it("un clic, o soltar en otro bloque, sigue como siempre", async () => {
    const e = await mount([equation, para("fin")]);
    await select(e, at(e, "fin"));
    expect(await drag(content("equation"), content("equation"), 1)).toBe(1);
    await drag(content("equation"), content("paragraph"), 40);
    expect(picked(e)).toBeNull();
  });
  it("no toma los gestos de un campo ni de un lienzo", async () => {
    const e = await mount([equation, para("fin")]);
    await select(e, at(e, "fin"));
    // Solo la marca de cada zona: el lienzo real no se dibuja en jsdom.
    for (const [tag, attrs] of [["textarea", {}], ["div", { "data-canvas-frame": "" }], ["div", { style: "cursor: grab" }]] as const) {
      const own = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) own.setAttribute(k, v);
      content("equation").append(own);
      await drag(own, own, 40);
      expect(picked(e)).toBeNull();
    }
  });
});

it("el texto plano lleva viñetas y números, sin escapes de Markdown", () => {
  const b = (type: string, text: string, props = {}, children: Block[] = []): Block => ({ id: text, type, props, content: [{ type: "text", text, styles: { bold: true } }], children });
  expect(plainText([b("paragraph", "cuesta $5_a"), b("bulletListItem", "uno", {}, [b("bulletListItem", "sub")]), b("numberedListItem", "tres", { start: 3 }), b("numberedListItem", "cuatro"), b("checkListItem", "hecho", { checked: true })]))
    .toBe("cuesta $5_a\n- uno\n  - sub\n3. tres\n4. cuatro\n[x] hecho");
});
