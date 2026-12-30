// Spec 018 §5: tiradores, barra y acciones de una fila de columnas, dentro de un editor real con su documento Yjs.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import { withCollaboration } from "@blocknote/core/yjs";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { TextSelection } from "prosemirror-state";
import { defaultProps, fromYjs, toYjs, type Block } from "@vnote/modules/content";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { columnWidthsExtension, moveColumn, removeColumn } from "./columnActions";
import { COLUMNS_OPEN_EVENT } from "./ColumnRow";
import type { LooseEditor } from "./looseEditor";
import { schema } from "./schema";
import { buildSlashItems } from "./slashItems";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
Range.prototype.getClientRects ??= () => [] as never;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
document.elementFromPoint ??= () => null;

const p = (id: string, text: string): Block => ({ id, type: "paragraph", props: defaultProps("paragraph"), content: text ? [{ type: "text", text, styles: {} }] : [], children: [] });
const col = (id: string, width: number | undefined, ...children: Block[]): Block => ({ id, type: "column", props: width === undefined ? {} : { width }, content: undefined, children });
const row = (...columns: Block[]): Block => ({ id: "fila", type: "columnList", props: {}, content: undefined, children: columns });
const two = (a?: number, b?: number) => [p("antes", "antes"), row(col("c1", a, p("p1", "uno")), col("c2", b, p("p2", "dos"))), p("fin", "fin")];
const three = (a?: number, b?: number, c?: number) => [row(col("c1", a, p("p1", "uno")), col("c2", b, p("p2", "dos"), p("vacio", "")), col("c3", c, p("p3", "tres"))), p("fin", "fin")];

let editor: LooseEditor, doc: Y.Doc, updates: number;
function View({ editable }: { editable: boolean }) {
  const options = withCollaboration({ collaboration: { fragment: doc.getXmlFragment("doc"), provider: { awareness: new Awareness(doc) }, user: { name: "yo", color: "red" } } });
  editor = useCreateBlockNote({ ...options, schema, animations: false, extensions: [...(options.extensions ?? []), columnWidthsExtension()] } as never, []);
  return <BlockNoteView editor={editor} editable={editable} formattingToolbar={false} sideMenu={false} slashMenu={false} />;
}
async function mount(blocks: Block[], editable = true) {
  doc = new Y.Doc();
  toYjs(blocks, doc.getXmlFragment("doc"));
  updates = 0;
  doc.on("update", () => { updates++; });
  const view = await renderWithI18n(<View editable={editable} />);
  await waitFor(() => expect(document.querySelector(".vn-column-row")).not.toBeNull());
  return view;
}
const saved = () => { const list = fromYjs(doc.getXmlFragment("doc")).find((b) => b.type === "columnList"); return list?.children.map((c) => c.props.width as number | undefined); };
const texts = () => fromYjs(doc.getXmlFragment("doc")).find((b) => b.type === "columnList")!.children.map((c) => c.children.map((b) => ((b.content ?? []) as { text: string }[]).map((t) => t.text).join("")));
const near = (want: number[]) => { const got = saved()!; expect(got).toHaveLength(want.length); got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 5)); };
const frame = () => document.querySelector<HTMLElement>(".vn-column-row")!;
const handles = () => screen.queryAllByRole("separator");
const bar = () => screen.queryByRole("toolbar", { name: "Opciones de las columnas" });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (el: Element, key: string, init = {}) => act(async () => { fireEvent.keyDown(el, { key, ...init }); });
const click = (el: Element) => act(async () => { fireEvent.click(el); });
const openBar = async () => { await act(async () => { window.dispatchEvent(new CustomEvent(COLUMNS_OPEN_EVENT, { detail: { id: "fila", focus: true } })); await new Promise((r) => setTimeout(r, 5)); }); expect(bar()).not.toBeNull(); };
const choose = async (trigger: Element, name: string | RegExp) => { await press(trigger, "Enter"); await click(await screen.findByRole(/^\d/.test(String(name)) ? "menuitemradio" : "menuitem", { name })); };

beforeEach(() => { document.body.innerHTML = ""; });

describe("documentos (RF-66)", () => {
  it("uno viejo se abre a partes iguales y no se escribe, tampoco al recibir cambios de otro equipo", async () => {
    await mount(three());
    expect(frame().style.getPropertyValue("--vn-w1")).toBe(String(100 / 3));
    expect(updates).toBe(0);
    const other = new Y.Doc();
    Y.applyUpdate(other, Y.encodeStateAsUpdate(doc));
    const last = (other.getXmlFragment("doc").get(0) as Y.XmlElement).get(1) as Y.XmlElement;
    ((last.get(0) as Y.XmlElement).get(0) as Y.XmlText).insert(0, "otro ");
    await act(async () => { Y.applyUpdate(doc, Y.encodeStateAsUpdate(other)); });
    expect(updates).toBe(1);
    expect(saved()).toEqual([undefined, undefined, undefined]);
  });
  it("unos anchos que ya no cuadran se ven a partes iguales, sin escribir al abrir", async () => {
    await mount(two(50, 25));
    expect(frame().style.getPropertyValue("--vn-w2")).toBe("50");
    expect(updates).toBe(0);
  });
  it("escribir en otra parte conserva los anchos", async () => {
    await mount(two(30, 70));
    await act(async () => { editor.updateBlock("fin", { content: "nuevo" }); });
    expect(saved()).toEqual([30, 70]);
  });
});

describe("tirador (RF-61, RF-62, RF-65)", () => {
  it("es un separador con nombre, valor y límites", async () => {
    await mount(three(50, 25, 25));
    expect(handles()).toHaveLength(2);
    const [first] = handles();
    expect(first).toHaveAccessibleName("Ancho entre las columnas 1 y 2");
    expect(first).toHaveAccessibleDescription("Arrastra o usa las flechas izquierda y derecha para cambiar el ancho");
    expect(first).toHaveAttribute("aria-valuenow", "50");
    expect(first).toHaveAttribute("aria-valuemin", "15");
    expect(first).toHaveAttribute("aria-valuemax", "60");
    expect(first).toHaveAttribute("aria-valuetext", "Columna 1: 50 %, columna 2: 25 %");
  });
  it("las flechas mueven 1, con Shift 5, e Inicio y Fin van a los límites", async () => {
    await mount(two());
    const key = async (k: string, init = {}) => { await press(handles()[0]!, k, init); return saved(); };
    expect(await key("ArrowLeft")).toEqual([49, 51]);
    expect(await key("ArrowRight", { shiftKey: true })).toEqual([54, 46]);
    expect(await key("Home")).toEqual([15, 85]);
    expect(await key("ArrowLeft")).toEqual([15, 85]);
    expect(await key("End")).toEqual([85, 15]);
  });

  /** Fila de 1048 px con un espacio de 48: 10 px por cada 1 %. */
  const sizes = () => {
    frame().getBoundingClientRect = () => new DOMRect(0, 0, 1048, 100);
    for (const h of handles()) h.getBoundingClientRect = () => new DOMRect(0, 0, 48, 100);
  };
  const pointer = (type: string, clientX: number, init = {}) => act(async () => { handles()[0]!.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, ...init })); });
  it("al arrastrar solo cambia la vista, sin volver a montar la fila; al soltar se guarda una vez", async () => {
    await mount(two());
    sizes();
    const before = frame(), handle = handles()[0]!, text = document.querySelector("[data-id=p1]");
    await pointer("pointerdown", 500);
    await pointer("pointermove", 400);
    await pointer("pointermove", 390);
    expect(frame().style.getPropertyValue("--vn-w1")).toBe("39");
    expect(updates).toBe(0);
    expect(frame()).toBe(before);
    expect(handles()[0]).toBe(handle);
    expect(document.querySelector("[data-id=p1]")).toBe(text);
    await pointer("pointerup", 390);
    expect(saved()).toEqual([39, 61]);
    expect(updates).toBe(1);
    await act(async () => { editor.undo(); });
    expect(saved()).toEqual([undefined, undefined]);
  });
  it("se ajusta a una proporción cercana, y con Shift no", async () => {
    await mount(two());
    sizes();
    await pointer("pointerdown", 500);
    await pointer("pointermove", 255);
    expect(handles()[0]).toHaveTextContent("25 / 75");
    expect(frame().style.getPropertyValue("--vn-w1")).toBe("25");
    await pointer("pointermove", 255, { shiftKey: true });
    expect(frame().style.getPropertyValue("--vn-w1")).toBe("25.5");
    await pointer("pointerup", 255);
    expect(saved()).toEqual([25.5, 74.5]);
  });
  it("un clic suelto, Esc y una cancelación no guardan nada", async () => {
    await mount(two());
    sizes();
    await pointer("pointerdown", 500);
    await pointer("pointermove", 502);
    await pointer("pointerup", 502);
    await pointer("pointerdown", 500);
    await pointer("pointermove", 300);
    await press(document.body, "Escape");
    await pointer("pointerup", 300);
    await pointer("pointerdown", 500);
    await pointer("pointermove", 300);
    await pointer("pointercancel", 300);
    expect(frame().style.getPropertyValue("--vn-w1")).toBe("50");
    expect(updates).toBe(0);
  });
  it("con la página bloqueada se respetan los anchos y no hay tiradores ni barra", async () => {
    const { rerender } = await mount(two(30, 70), false);
    expect(frame().style.getPropertyValue("--vn-w1")).toBe("30");
    expect(handles()).toHaveLength(0);
    await act(async () => { fireEvent.pointerDown(frame()); });
    expect(bar()).toBeNull();
    await act(async () => { rerender(<View editable />); });
    expect(handles()).toHaveLength(1);
    await act(async () => { rerender(<View editable={false} />); });
    expect(handles()).toHaveLength(0);
  });
});

describe("barra (RF-63, RF-64, RF-67 a RF-69)", () => {
  it("sale con un clic en la fila, se va al escribir y se cierra con Esc", async () => {
    await mount(two());
    expect(bar()).toBeNull();
    await act(async () => { fireEvent.pointerDown(document.querySelector("[data-id=p1]")!); });
    expect(bar()).not.toBeNull();
    await press(editor.prosemirrorView.dom, "a");
    expect(bar()).toBeNull();
    await openBar();
    expect(document.activeElement).toBe(button("Proporción: 50 / 50"));
    await press(document.activeElement!, "Escape");
    expect(bar()).toBeNull();
  });
  it("Tab recorre la barra, luego los tiradores y vuelve al texto", async () => {
    await mount(two(30, 70));
    await openBar();
    const names: (string | null)[] = [];
    for (let i = 0; i < 7; i++) { names.push(document.activeElement!.getAttribute("aria-label") ?? document.activeElement!.textContent); await press(document.activeElement!, "Tab"); }
    expect(names).toEqual(["Proporción: 30 / 70", "Restablecer a partes iguales", "Agregar columna", "1", "Ancho de la columna 1 en porcentaje", "Más opciones de la columna 1", "Ancho entre las columnas 1 y 2"]);
    expect(editor.prosemirrorView.dom.contains(document.activeElement)).toBe(true);
  });
  it("muestra los números reales y aplica una proporción en un paso de Deshacer", async () => {
    await mount(two(42, 58));
    await openBar();
    await choose(button("Proporción: 42 / 58"), "33 / 67");
    near([100 / 3, 200 / 3]);
    expect(frame().querySelector("[role=status]")).toHaveTextContent("Proporción 33 / 67");
    await act(async () => { editor.undo(); });
    expect(saved()).toEqual([42, 58]);
  });
  it("restablece a partes iguales y se desactiva cuando ya lo son", async () => {
    await mount(two(30, 70));
    await openBar();
    button("Restablecer a partes iguales").focus();
    await click(button("Restablecer a partes iguales"));
    near([50, 50]);
    expect(button("Restablecer a partes iguales")).toBeDisabled();
    await waitFor(() => expect(document.activeElement).toBe(button("Proporción: 50 / 50")));
  });
  it("escribe el ancho exacto; lo no válido se avisa y no se aplica", async () => {
    await mount(three(50, 25, 25));
    await openBar();
    const field = () => screen.getByLabelText<HTMLInputElement>("Ancho de la columna 1 en porcentaje");
    const type = async (value: string) => { await act(async () => { fireEvent.change(field(), { target: { value } }); }); await press(field(), "Enter"); };
    for (const wrong of ["14", "71", "", "abc"]) {
      await type(wrong);
      expect(screen.getByRole("alert")).toHaveTextContent("Escribe un número entre 15 y 70.");
      expect(field()).toHaveAttribute("aria-invalid", "true");
      expect(field()).toHaveAccessibleDescription("Escribe un número entre 15 y 70.");
      expect(updates).toBe(0);
    }
    await act(async () => { field().focus(); field().blur(); });
    expect(field()).toHaveValue("50");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await type("40");
    expect(saved()).toEqual([40, 30, 30]);
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => { fireEvent.change(field(), { target: { value: "60" } }); });
    await press(field(), "Escape");
    expect(field()).toHaveValue("40");
    expect(bar()).not.toBeNull();
  });
  it("escribir 33 no reemplaza a 33⅓", async () => {
    await mount(three());
    await openBar();
    const field = screen.getByLabelText("Ancho de la columna 1 en porcentaje");
    await act(async () => { fireEvent.change(field, { target: { value: "33" } }); });
    await press(field, "Enter");
    expect(updates).toBe(0);
  });
  it("agrega una tercera columna, a partes iguales, y ya no deja más", async () => {
    await mount(two(30, 70));
    await openBar();
    await click(button("Agregar columna"));
    expect(texts()).toEqual([["uno"], ["dos"], [""]]);
    expect(saved()).toEqual([undefined, undefined, undefined]);
    expect(editor.getParentBlock(editor.getTextCursorPosition().block).id).toBe(editor.getBlock("fila").children[2].id);
    expect(button("Agregar columna (máximo 3)")).toBeDisabled();
    await act(async () => { editor.undo(); });
    expect(saved()).toEqual([30, 70]);
    expect(texts()).toEqual([["uno"], ["dos"]]);
  });
  it("quita la columna elegida y conserva su contenido, sin los párrafos vacíos", async () => {
    await mount(three(50, 25, 25));
    await openBar();
    await click(screen.getByRole("radio", { name: "2" }));
    await choose(button("Más opciones de la columna 2"), "Quitar columna");
    expect(texts()).toEqual([["uno", "dos"], ["tres"]]);
    expect(saved()).toEqual([undefined, undefined]);
    expect(frame().querySelector("[role=status]")).toHaveTextContent("Columna 2 quitada. Su contenido pasó a la columna vecina.");
    await act(async () => { editor.undo(); });
    expect(texts()).toEqual([["uno"], ["dos", ""], ["tres"]]);
    expect(saved()).toEqual([50, 25, 25]);
  });
  it("mueve la columna con su ancho y sigue elegida; en los extremos se desactiva", async () => {
    await mount(three(50, 30, 20));
    await openBar();
    await press(button("Más opciones de la columna 1"), "Enter");
    expect(await screen.findByRole("menuitem", { name: "Mover a la izquierda" })).toHaveAttribute("aria-disabled", "true");
    await click(screen.getByRole("menuitem", { name: "Mover a la derecha" }));
    expect(saved()).toEqual([30, 50, 20]);
    expect(texts()).toEqual([["dos", ""], ["uno"], ["tres"]]);
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
    await act(async () => { editor.undo(); });
    expect(saved()).toEqual([50, 30, 20]);
  });
  it("Esc en el menú de proporciones solo lo cierra y devuelve el foco a su botón, también si se abrió con el ratón", async () => {
    await mount(two());
    await openBar();
    const ratio = button("Proporción: 50 / 50");
    await act(async () => { fireEvent.pointerDown(ratio, { button: 0, ctrlKey: false }); });
    const option = await screen.findByRole("menuitemradio", { name: "33 / 67" });
    await act(async () => { option.focus(); });
    await press(option, "Escape");
    await waitFor(() => expect(document.activeElement).toBe(ratio));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(bar()).not.toBeNull();
  });
  it("tras usarla con el ratón se va al salir el puntero; con el teclado se queda", async () => {
    await mount(three());
    const out = () => act(async () => { fireEvent.pointerMove(document.body); await new Promise((r) => setTimeout(r, 300)); });
    await act(async () => { fireEvent.pointerDown(document.querySelector("[data-id=p1]")!); });
    const more = button("Más opciones de la columna 1");
    await act(async () => { fireEvent.pointerDown(more, { button: 0 }); });
    const item = await screen.findByRole("menuitem", { name: "Mover a la derecha" });
    await act(async () => { fireEvent.pointerDown(item); fireEvent.click(item); });
    expect(texts()[1]).toEqual(["uno"]);
    await waitFor(() => expect(editor.prosemirrorView.dom.contains(document.activeElement)).toBe(true));
    await act(async () => { button("Más opciones de la columna 2").focus(); }); // el foco se queda en un botón
    await out();
    expect(bar()).toBeNull();
    await openBar();
    await out();
    expect(bar()).not.toBeNull();
    const field = screen.getByLabelText("Ancho de la columna 2 en porcentaje");
    await act(async () => { fireEvent.pointerDown(field); field.focus(); });
    await out();
    expect(bar()).not.toBeNull();
  });
  it("«Ajustar columnas» del menú «/» la abre y enfoca, también desde un bloque con sangría", async () => {
    const nested = { ...p("p1", "uno"), children: [p("hijo", "hijo")] };
    await mount([p("antes", "antes"), row(col("c1", undefined, nested), col("c2", undefined, p("p2", "dos")))]);
    const titles = () => buildSlashItems(editor, (k) => k, "").map((i) => i.title).filter((k) => /^columns\.|cornell/.test(k));
    editor.setTextCursorPosition("antes");
    expect(titles()).toEqual(["columns.slash2", "columns.slash3", "study.templates.cornell.title"]);
    editor.setTextCursorPosition("hijo");
    expect(titles()).toEqual(["columns.slashAdjust"]);
    await act(async () => { buildSlashItems(editor, (k) => k, "").find((i) => i.title === "columns.slashAdjust")!.onItemClick(); await new Promise((r) => setTimeout(r, 5)); });
    expect(document.activeElement).toBe(button("Proporción: 50 / 50"));
  });
  it("cada columna queda donde la numera editor.css (`.node-column:nth-child`)", async () => {
    await mount(three());
    expect([1, 2, 3].map((n) => frame().querySelector(`.vn-columns .node-column:nth-child(${n}) .vn-column`)?.getAttribute("data-id"))).toEqual(["c1", "c2", "c3"]);
  });
  it("con dos columnas no se puede quitar", async () => {
    await mount(two());
    await openBar();
    await press(button("Más opciones de la columna 1"), "Enter");
    expect(await screen.findByRole("menuitem", { name: "Quitar columna Mínimo 2" })).toHaveAttribute("aria-disabled", "true");
  });
});

describe("cursor", () => {
  const cursorAt = (id: string, offset: number) => act(async () => {
    const v = editor.prosemirrorView;
    let pos = -1;
    v.state.doc.descendants((n: { attrs: { id?: string } }, at: number) => { if (n.attrs.id === id) pos = at; });
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 2 + offset)));
  });
  const where = () => ({ id: editor.getTextCursorPosition().block.id, offset: editor.prosemirrorView.state.selection.$from.parentOffset });
  it("sigue en su texto al mover y al quitar la columna", async () => {
    await mount(three());
    await cursorAt("p2", 2);
    await act(async () => { moveColumn(editor, "fila", 1, 0); });
    expect(where()).toEqual({ id: "p2", offset: 2 });
    await act(async () => { removeColumn(editor, "fila", 0); });
    expect(where()).toEqual({ id: "p2", offset: 2 });
  });
  it("fuera de la fila, ni se mueve", async () => {
    await mount(three());
    await cursorAt("fin", 1);
    await act(async () => { removeColumn(editor, "fila", 2); });
    expect(where()).toEqual({ id: "fin", offset: 1 });
  });
  it("en la barra/tirador, AltGr+Z (Ctrl+Alt en Windows) no dispara deshacer ni rehacer", async () => {
    await mount(two());
    await openBar();
    const undo = vi.spyOn(editor, "undo");
    const redo = vi.spyOn(editor, "redo");
    const sep = frame().querySelector('[role="separator"]')!;
    for (const key of ["z", "y"]) {
      const ev = new KeyboardEvent("keydown", { key, ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
      Object.defineProperty(ev, "getModifierState", { value: (k: string) => k === "AltGraph" });
      await act(async () => { sep.dispatchEvent(ev); });
    }
    expect(undo).not.toHaveBeenCalled();
    expect(redo).not.toHaveBeenCalled();
  });
});
