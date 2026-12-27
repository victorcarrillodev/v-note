// Spec 018 §4 (RF-45 a RF-60): vista de archivo completo sobre un editor de página real.
import { StrictMode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BlockNoteEditor } from "@blocknote/core";
import { TextSelection } from "prosemirror-state";
import type { CodeFileChange } from "@vnote/modules/content";
import { RunnerProvider, type RunnerApi, type RunResult } from "@vnote/modules/runner/ui";
import { renderWithI18n } from "../../../session/ui/testSupport/renderWithI18n";
import { schema } from "../schema";
import { CodeFileView } from "./CodeFileView";
import { setFileLanguage } from "./fileCommands";
import type { FileEditor } from "./fileEditor";
import { placeOf } from "./fileModel";

let engine: FileEditor;
vi.mock("./fileEditor", async (original) => {
  const real = await original<typeof import("./fileEditor")>();
  return { ...real, createFileEditor: (...args: Parameters<typeof real.createFileEditor>) => (engine = real.createFileEditor(...args)) };
});

// jsdom no calcula geometría ni captura el puntero.
const rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
Range.prototype.getClientRects = () => [rect] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => rect;
Element.prototype.getClientRects = () => [rect] as unknown as DOMRectList;
Element.prototype.setPointerCapture = () => {};
Element.prototype.scrollBy = (() => {}) as never;

const code = (id: string, content: string, file = "", over: object = {}) => ({ id, type: "codeBlock" as const, props: { language: "python", file, ...over }, content });
const para = (id: string) => ({ id, type: "paragraph" as const, content: id });
const PAGE = [para("p0"), code("a", "x = 1\ny = 2", "main.py"), para("p1"), code("b", "print(x)", "main.py", { hidden: true }), code("c", "1 + 1", "util.js", { language: "javascript" }), code("solo", "nota = 2"), para("p2")];

const hosts: HTMLElement[] = [];
function makeEditor(blocks: object[] = PAGE) {
  const editor = BlockNoteEditor.create({ schema, initialContent: blocks as never });
  hosts.push(document.body.appendChild(document.createElement("div")));
  editor.mount(hosts.at(-1)!);
  return editor;
}
type Editor = ReturnType<typeof makeEditor>;
const textOf = (e: Editor, id: string) => (e.getBlock(id)?.content as { text: string }[] | undefined)?.map((c) => c.text).join("");
/** Bloques de código de la página: archivo y texto. */
const codeOf = (e: Editor) => e.document.filter((b) => b.type === "codeBlock").map((b) => `${(b.props as { file: string }).file}|${textOf(e, b.id)}`);

let onClose: ReturnType<typeof vi.fn>;
let setEditor: (e: Editor | null) => void;
const ok: RunResult = { ok: true, stdout: "", stderr: "", ms: 5 };
async function open(e: Editor, blockId = "a", { readOnly = false, settings = false, run, onDraft = () => {} }: { readOnly?: boolean; settings?: boolean; run?: RunnerApi["run"]; onDraft?: (changes: readonly CodeFileChange[] | null) => void } = {}) {
  onClose = vi.fn();
  function Page() {
    const [shown, setShown] = useState(true);
    const [editor, change] = useState<Editor | null>(e);
    setEditor = change;
    return shown ? <CodeFileView editor={editor} blockId={blockId} settingsOpen={settings} readOnly={readOnly} onDraft={onDraft} onClose={() => { onClose(); setShown(false); }} /> : null;
  }
  const r = await renderWithI18n(<StrictMode><RunnerProvider value={{ run: run ?? (async () => ok) }}><Page /></RunnerProvider></StrictMode>);
  await screen.findByRole("dialog");
  return { ...r, user: userEvent.setup() };
}
/** Escribe en el editor de la vista, en un punto de un fragmento. */
const write = (fragment: number, offset: number, text: string) => act(async () => {
  const at = placeOf(engine.view.state.doc, fragment).start + offset;
  engine.view.dispatch(engine.view.state.tr.insertText(text, at));
});
const caret = (fragment: number, offset: number, to = offset) => act(async () => {
  const { doc, tr } = engine.view.state;
  const { start } = placeOf(doc, fragment);
  engine.view.dispatch(tr.setSelection(TextSelection.create(doc, start + offset, start + to)));
});
const press = (key: string, mods: object = {}, on: Element = document.activeElement!) => act(async () => { fireEvent.keyDown(on, { key, ...mods }); });
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const statusBar = () => screen.getByRole("group", { name: "Estado del editor" });
const pick = async (user: ReturnType<typeof userEvent.setup>, menu: string | RegExp, item: RegExp) => { await user.click(button(menu)); await user.click(await screen.findByRole("menuitem", { name: item })); await tick(); };

beforeEach(() => localStorage.clear());
afterEach(() => { hosts.splice(0).forEach((h) => h.remove()); });

describe("abrir (RF-45, RF-46, RF-48)", () => {
  it("muestra el archivo entero con el cursor y el foco en el fragmento de origen", async () => {
    const e = makeEditor();
    await open(e, "b");
    expect(screen.getByRole("dialog", { name: "Archivo completo: main.py" })).toBeInTheDocument();
    const box = screen.getByRole("textbox", { name: "Código de main.py" });
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription(/Pulsa F6/);
    expect(document.querySelectorAll("pre[data-fragment]")).toHaveLength(2);
    expect(statusBar()).toHaveTextContent("Línea 3, columna 1");
    expect(statusBar()).toHaveTextContent("Fragmento 2/2");
    expect(screen.getByRole("group", { name: "Fragmento 2 de 2" })).toHaveTextContent("fragmento 2/2 · oculto en la página");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["main.py", "util.js"]);
  });
  it("un bloque independiente que se divide pasa a ser un archivo con nombre libre al cerrar", async () => {
    const e = makeEditor();
    await open(e, "solo");
    await caret(0, 4);
    await press("Enter", { ctrlKey: true, shiftKey: true });
    await userEvent.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e).filter((c) => c.startsWith("main2.py|")).length).toBe(2);
    await open(e, "solo");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("main2.py");
    expect(statusBar()).toHaveTextContent("Fragmento 1/2");
  });
  it("un bloque independiente va en su propia pestaña, la primera y sin separador", async () => {
    await open(makeEditor(), "solo");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Independiente", "main.py", "util.js"]);
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Independiente");
    expect(screen.queryByRole("group", { name: /^Fragmento/ })).toBeNull();
  });
});

describe("aplicar (RF-47, RF-53, RF-58)", () => {
  it("la página no cambia hasta cerrar y todo se deshace en un paso, también lo de otra pestaña", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await write(0, 0, "# ");
    await user.click(screen.getByRole("tab", { name: "util.js" }));
    await write(0, 0, "9 + ");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["main.py con cambios", "util.js con cambios"]);
    const before = codeOf(makeEditor());
    expect(codeOf(e)).toEqual(before);
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(codeOf(e)).toEqual(["main.py|# x = 1\ny = 2", "main.py|print(x)", "util.js|9 + 1 + 1", "|nota = 2"]);
    act(() => { e.undo(); });
    expect(codeOf(e)).toEqual(before);
  });
  it("aplica lo escrito si se desmonta sin cerrarla", async () => {
    const e = makeEditor();
    const { unmount } = await open(e);
    await write(1, 0, "# ");
    unmount();
    expect(textOf(e, "b")).toBe("# print(x)");
  });
  it("un fragmento vaciado conserva su bloque", async () => {
    const e = makeEditor();
    await open(e, "b");
    await act(async () => { const { start, node } = placeOf(engine.view.state.doc, 1); engine.view.dispatch(engine.view.state.tr.delete(start, start + node.content.size)); });
    await press("Escape");
    expect(codeOf(e).slice(0, 2)).toEqual(["main.py|x = 1\ny = 2", "main.py|"]);
  });
  it("cerrar mientras la página se recarga espera a que vuelva y aplica ahí", async () => {
    const e = makeEditor();
    await open(e);
    await write(0, 0, "# ");
    await act(async () => setEditor(null));
    await press("Escape");
    expect(onClose).not.toHaveBeenCalled();
    const fresh = makeEditor();
    await act(async () => setEditor(fresh));
    expect(onClose).toHaveBeenCalled();
    expect(textOf(fresh, "a")).toBe("# x = 1\ny = 2");
  });
});

describe("pestañas y nombres (RF-50, RF-59)", () => {
  it("«+» crea un archivo con el lenguaje de su extensión y al final de la página; valida el nombre", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await user.click(button("Nuevo archivo"));
    const field = await screen.findByRole("textbox", { name: "Nombre del archivo" });
    await user.type(field, "MAIN.py{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Ya hay un archivo llamado «MAIN.py»");
    await user.clear(field);
    await user.type(field, "nuevo.ts{Enter}");
    await tick();
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("nuevo.ts con cambios");
    expect(screen.getByRole("textbox", { name: "Código de nuevo.ts" })).toHaveFocus();
    await write(0, 0, "let z");
    await press("Escape");
    expect(e.document.at(-1)).toMatchObject({ type: "codeBlock", props: { file: "nuevo.ts", language: "typescript" } });
    expect(codeOf(e).at(-1)).toBe("nuevo.ts|let z");
  });
  it("F2 en la pestaña renombra todos los fragmentos; Esc en el campo solo cancela", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    const tab = () => screen.getByRole("tab", { selected: true });
    await press("F2", {}, tab());
    await tick();
    expect(screen.getByRole("textbox", { name: "Nombre del archivo" })).toHaveFocus();
    await press("Escape");
    await tick();
    expect(onClose).not.toHaveBeenCalled();
    expect(tab()).toHaveFocus();
    await user.dblClick(tab());
    await tick();
    await user.keyboard("app.py{Enter}");
    await tick();
    expect(tab()).toHaveTextContent("app.py con cambios");
    await press("Escape");
    expect(codeOf(e).slice(0, 2)).toEqual(["app.py|x = 1\ny = 2", "app.py|print(x)"]);
  });
  it("«+» con el nombre que acaba de dejar libre un renombrado: va al final y no cambia el lenguaje del renombrado", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await press("F2", {}, screen.getByRole("tab", { selected: true }));
    await tick();
    await user.keyboard("viejo.py{Enter}");
    await tick();
    await user.click(button("Nuevo archivo"));
    await user.type(await screen.findByRole("textbox", { name: "Nombre del archivo" }), "main.py{Enter}");
    await tick();
    await write(0, 0, "SELECT 1");
    act(() => { engine.run(setFileLanguage("sql")); });
    await press("Escape");
    const languages = (file: string) => e.document.filter((b) => (b.props as { file?: string }).file === file).map((b) => (b.props as { language: string }).language);
    expect.soft(languages("viejo.py")).toEqual(["python", "python"]);
    expect.soft(languages("main.py")).toEqual(["sql"]);
    expect(codeOf(e).at(-1)).toBe("main.py|SELECT 1");
  });
});

describe("fragmentos (RF-49)", () => {
  it("dividir desde el menú y con deshacer propio de la vista", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await caret(0, 5);
    await pick(user, "Acciones del fragmento 1", /Dividir en el cursor/);
    expect(screen.getByText("Fragmento dividido. Ahora hay 3.")).toHaveAttribute("role", "status");
    await waitFor(() => expect(engine.view.dom).toHaveFocus());
    await press("z", { ctrlKey: true });
    expect(screen.getAllByRole("group", { name: /^Fragmento/ })).toHaveLength(2);
    await press("Z", { ctrlKey: true, shiftKey: true });
    await press("Escape");
    expect(codeOf(e).slice(0, 3)).toEqual(["main.py|x = 1", "main.py|y = 2", "main.py|print(x)"]);
  });
  it("unir desde el menú «Más» quita el bloque sobrante", async () => {
    const e = makeEditor();
    const { user } = await open(e, "b");
    await pick(user, "Más opciones del archivo", /Unir con el anterior/);
    await press("Escape");
    expect(codeOf(e)[0]).toBe("main.py|x = 1\ny = 2\nprint(x)");
    expect(e.getBlock("b")).toBeUndefined();
  });
  it("las flechas en el asa mueven el fragmento, lo anuncian y el foco sigue en su asa", async () => {
    const e = makeEditor();
    await open(e);
    act(() => button("Mover fragmento 2").focus());
    await press("ArrowUp");
    await tick();
    expect(button("Mover fragmento 1")).toHaveFocus();
    expect(screen.getByText("Fragmento 2 movido a la posición 1 de 2")).toBeInTheDocument();
    act(() => engine.view.focus()); // sin el tooltip del asa, que se quedaría el primer Esc
    await press("Escape");
    expect(codeOf(e).slice(0, 2)).toEqual(["main.py|print(x)", "main.py|x = 1\ny = 2"]);
    expect(e.document.map((b) => b.type)).toEqual(PAGE.map((b) => b.type)); // lo de en medio no se mueve
  });
  it("arrastrar el asa reordena; Esc cancela el arrastre sin cerrar la vista", async () => {
    const e = makeEditor();
    await open(e);
    document.querySelectorAll("pre[data-fragment]").forEach((el, i) => { el.getBoundingClientRect = () => ({ ...rect, top: i * 100, bottom: i * 100 + 90 }); });
    const drag = async (cancel: boolean) => {
      const handle = button("Mover fragmento 1");
      await act(async () => { fireEvent.pointerDown(handle, { button: 0, clientY: 5 }); fireEvent.pointerMove(handle, { clientY: 150 }); });
      expect(document.querySelector(".vn-drop-after")).not.toBeNull();
      if (cancel) { await press("Escape"); expect(document.querySelector(".vn-drop-after")).toBeNull(); }
      await act(async () => { fireEvent.pointerMove(handle, { clientY: 160 }); fireEvent.pointerUp(handle); });
    };
    await drag(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(engine.view.state.doc.firstChild!.textContent).toBe("x = 1\ny = 2");
    await drag(false);
    expect(engine.view.state.doc.firstChild!.textContent).toBe("print(x)");
  });
});

describe("buscar, reemplazar e ir a línea (RF-50)", () => {
  it("Ctrl+F busca lo seleccionado, cuenta y recorre; Esc cierra primero la barra", async () => {
    await open(makeEditor());
    await caret(0, 0, 1);
    await press("f", { ctrlKey: true });
    await tick();
    const field = screen.getByRole("textbox", { name: "Buscar en el archivo" });
    expect(field).toHaveFocus();
    expect(field).toHaveValue("x");
    const bar = within(screen.getByRole("search"));
    expect(bar.getByRole("status")).toHaveTextContent("1 de 2");
    await press("Enter");
    expect(bar.getByRole("status")).toHaveTextContent("2 de 2");
    await press("Enter", { shiftKey: true });
    expect(bar.getByRole("status")).toHaveTextContent("1 de 2");
    await press("Escape");
    await tick();
    expect(screen.queryByRole("search")).toBeNull();
    expect(engine.view.dom).toHaveFocus();
    expect(document.querySelector(".vn-match")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await press("Escape");
    expect(onClose).toHaveBeenCalled();
  });
  it("Ctrl+H reemplaza todo en un paso y respeta «Mayúsculas»", async () => {
    const e = makeEditor([code("a", "Nodo nodo", "m.py"), code("b", "nodo", "m.py")]);
    const { user } = await open(e);
    await press("h", { ctrlKey: true });
    await tick();
    await user.type(screen.getByRole("textbox", { name: "Buscar en el archivo" }), "nodo");
    await user.click(screen.getByRole("checkbox", { name: "Distinguir mayúsculas y minúsculas" }));
    await user.type(screen.getByRole("textbox", { name: "Reemplazar con" }), "hoja");
    await user.click(button("Reemplazar todo"));
    expect(screen.getByText("Se reemplazaron 2 coincidencias.")).toBeInTheDocument();
    expect(screen.getByText("Sin coincidencias")).toBeInTheDocument();
    expect(button("Siguiente")).toBeDisabled();
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e)).toEqual(["m.py|Nodo hoja", "m.py|hoja"]);
  });
  it("al cambiar de pestaña busca en el archivo nuevo y no deja resalte en el anterior", async () => {
    const { user } = await open(makeEditor());
    await user.click(button("Buscar"));
    await user.type(screen.getByRole("textbox", { name: "Buscar en el archivo" }), "1");
    expect(within(screen.getByRole("search")).getByRole("status")).toHaveTextContent("1 de 1");
    await user.click(screen.getByRole("tab", { name: "util.js" }));
    expect(within(screen.getByRole("search")).getByRole("status")).toHaveTextContent("1 de 2");
    await user.click(button("Cerrar la barra"));
    await user.click(screen.getByRole("tab", { name: "main.py" }));
    expect(document.querySelector(".vn-match")).toBeNull();
  });
  it("Ctrl+G va a la línea del archivo completo y vuelve al editor", async () => {
    const { user } = await open(makeEditor());
    await press("g", { ctrlKey: true });
    await tick();
    const field = screen.getByRole("spinbutton", { name: "Número de línea" });
    expect(field).toHaveFocus();
    await user.clear(field);
    await user.type(field, "99{Enter}");
    expect(statusBar()).toHaveTextContent("Línea 3, columna 1");
    expect(engine.view.dom).toHaveFocus();
    expect(screen.queryByRole("search")).toBeNull();
  });
});

describe("teclado (RF-51, RF-56)", () => {
  it("Esc con sugerencias abiertas solo cierra la lista", async () => {
    await open(makeEditor([code("a", "total = 1\n", "m.py")]));
    await caret(0, 10);
    await act(async () => { engine.view.dispatch(engine.view.state.tr.insertText("tot")); });
    expect(screen.getByRole("dialog")).toContainElement(screen.getByRole("listbox"));
    await press("Escape");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
  it("F6 y Shift+F6 recorren barra, editor, salida y estado", async () => {
    const { user } = await open(makeEditor());
    await user.click(button("Ejecutar"));
    await screen.findByRole("region", { name: "Salida" });
    act(() => engine.view.focus());
    await press("F6"); expect(screen.getByRole("region", { name: "Salida" })).toHaveFocus();
    await press("F6"); expect(statusBar()).toContainElement(document.activeElement as HTMLElement);
    await press("F6"); expect(screen.getByRole("tab", { selected: true })).toHaveFocus();
    await press("F6"); expect(engine.view.dom).toHaveFocus();
    await press("F6", { shiftKey: true }); expect(screen.getByRole("tab", { selected: true })).toHaveFocus();
  });
  it("comentar en un lenguaje sin comentarios lo explica", async () => {
    const { user } = await open(makeEditor([code("a", "hola", "", { language: "text" })]));
    await pick(user, "Más opciones del archivo", /Comentar línea/);
    expect(screen.getByText("Este lenguaje no tiene comentarios.")).toBeInTheDocument();
  });
});

describe("ejecutar (RF-52)", () => {
  it("usa el texto de la vista, sin aplicarlo, y muestra la salida", async () => {
    const e = makeEditor();
    const run = vi.fn(async () => ({ ...ok, stdout: "tres" }));
    const { user } = await open(e, "a", { run });
    await write(1, 0, "# ");
    await user.click(button("Ejecutar"));
    expect(run).toHaveBeenCalledWith("python", "x = 1\ny = 2\n# print(x)", expect.anything());
    expect(await screen.findByRole("region", { name: "Salida" })).toHaveTextContent("tres");
    expect(screen.getByText("Ejecución terminada en 5 ms")).toBeInTheDocument();
    await waitFor(() => expect(button("Ejecutar")).toHaveFocus());
    expect(textOf(e, "b")).toBe("print(x)");
    await user.click(button("Limpiar"));
    expect(screen.queryByRole("region", { name: "Salida" })).toBeNull();
  });
});

describe("lenguaje y ajustes (RF-50, RF-54)", () => {
  it("cambiar el lenguaje se aplica a todos los fragmentos al cerrar", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await user.click(screen.getByRole("combobox", { name: "Lenguaje del bloque" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Rust" }));
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(["a", "b"].map((id) => (e.getBlock(id)!.props as { language: string }).language)).toEqual(["rust", "rust"]);
  });
  it("se abre con los ajustes desplegados; ocultar límites quita los separadores y se recuerda", async () => {
    const { user } = await open(makeEditor(), "a", { settings: true });
    const panel = within(await screen.findByRole("group", { name: "Ajustes del editor" }));
    expect(screen.getAllByRole("group", { name: /^Fragmento/, hidden: true })).toHaveLength(2);
    await user.click(panel.getByRole("switch", { name: "Mostrar límites entre fragmentos" }));
    expect(screen.queryAllByRole("group", { name: /^Fragmento/, hidden: true })).toHaveLength(0);
    await user.click(panel.getByRole("switch", { name: "Ajustar líneas largas" }));
    expect(engine.view.dom.parentElement).toHaveAttribute("data-wrap");
    expect(JSON.parse(localStorage.getItem("vnote:codeEditor")!)).toMatchObject({ boundaries: false, wrap: true });
    await user.click(panel.getByRole("switch", { name: "Mostrar límites entre fragmentos" }));
    await user.click(panel.getByRole("switch", { name: "Ajustar líneas largas" }));
  });
});

describe("cambios externos (RF-60)", () => {
  const change = (e: Editor, id: string, content: string) => act(async () => { e.updateBlock(id, { content } as never); });
  it("avisa sin robar el foco; «Recargar» trae la página y se puede deshacer", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await write(0, 0, "mío ");
    await change(e, "p1", "otro párrafo");
    expect(screen.queryByRole("alert")).toBeNull(); // no toca ningún archivo
    await change(e, "a", "externo");
    expect(screen.getByRole("alert")).toHaveTextContent("La página cambió mientras editabas");
    expect(engine.view.dom).toHaveFocus();
    await user.click(button("Recargar"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(placeOf(engine.view.state.doc, 0).node.textContent).toBe("externo");
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("main.py");
    await tick();
    await press("z", { ctrlKey: true });
    await press("Escape");
    expect(textOf(e, "a")).toBe("mío x = 1\ny = 2");
  });
  it("«Conservar mis cambios» cierra el aviso, vuelve a salir con otro cambio y cerrar no pisa lo que no toqué", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await write(0, 0, "mío ");
    await change(e, "b", "externo");
    await user.click(button("Conservar mis cambios"));
    expect(screen.queryByRole("alert")).toBeNull();
    await change(e, "b", "externo 2");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e).slice(0, 2)).toEqual(["main.py|mío x = 1\ny = 2", "main.py|externo 2"]);
  });
  it("deshacer «Recargar» recupera lo mío sin borrar ni pisar lo de fuera que no toqué", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await write(0, 0, "mío ");
    await act(async () => { e.updateBlock("b", { content: "externo" } as never); e.insertBlocks([code("n", "agregado fuera", "main.py")], "b", "after"); });
    await user.click(button("Recargar"));
    await tick();
    await press("z", { ctrlKey: true });
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e).slice(0, 3)).toEqual(["main.py|mío x = 1\ny = 2", "main.py|externo", "main.py|agregado fuera"]);
  });
  it("la versión de partida se deshace y se rehace con el texto en cada «Recargar», también la del indicador y el borrador", async () => {
    const e = makeEditor();
    const onDraft = vi.fn();
    const { user } = await open(e, "a", { onDraft });
    const reload = async () => { await user.click(button("Recargar")); await tick(); };
    const state = async () => {
      act(() => { window.dispatchEvent(new Event("pagehide")); }); // guarda el borrador en el momento
      const main = (onDraft.mock.lastCall?.[0] as CodeFileChange[] | null | undefined)?.[0];
      return [screen.getByRole("tab", { selected: true }).textContent, placeOf(engine.view.state.doc, 0).node.textContent, main?.opened.parts[0]!.text];
    };
    await write(0, 0, "mío ");
    const mine = ["main.py con cambios", "mío x = 1\ny = 2", "x = 1\ny = 2"];
    expect(await state()).toEqual(mine);
    await change(e, "a", "uno"); await reload();
    expect(await state()).toEqual(["main.py", "uno", undefined]);
    await change(e, "a", "dos"); await reload();
    expect(await state()).toEqual(["main.py", "dos", undefined]);
    await press("z", { ctrlKey: true }); expect(await state()).toEqual(["main.py", "uno", undefined]);
    await press("z", { ctrlKey: true }); expect(await state()).toEqual(mine);
    await press("y", { ctrlKey: true }); expect(await state()).toEqual(["main.py", "uno", undefined]);
    await press("y", { ctrlKey: true }); expect(await state()).toEqual(["main.py", "dos", undefined]);
    await write(0, 0, "# ");
    expect(await state()).toEqual(["main.py con cambios", "# dos", "dos"]);
    await press("Escape");
    expect(codeOf(e).slice(0, 2)).toEqual(["main.py|# dos", "main.py|print(x)"]);
  });
  it("deshacer un «Recargar» que trajo otro texto en un fragmento que no toqué no lo cuenta como mío", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await change(e, "b", "externo");
    await user.click(button("Recargar"));
    await tick();
    await press("z", { ctrlKey: true });
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("main.py");
    await press("Escape");
    expect(codeOf(e).slice(0, 2)).toEqual(["main.py|x = 1\ny = 2", "main.py|externo"]);
  });
  it("si lo renombraron fuera, deshacer «Recargar» no le devuelve el nombre anterior en la página, aunque lo renombren otra vez", async () => {
    const e = makeEditor();
    const rename = (file: string) => act(async () => { for (const id of ["a", "b"]) e.updateBlock(id, { props: { file } } as never); });
    const { user } = await open(e);
    const tab = () => screen.getByRole("tab", { selected: true }).textContent;
    await write(0, 0, "mío ");
    await rename("app.py");
    await user.click(button("Recargar"));
    await tick();
    expect(tab()).toBe("app.py");
    await press("z", { ctrlKey: true });
    expect(tab()).toBe("main.py con cambios");
    await rename("final.py");
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e).slice(0, 2)).toEqual(["final.py|mío x = 1\ny = 2", "final.py|print(x)"]);
  });
  it("si le puse otro nombre, «Recargar» y deshacer lo conservan; uno nuevo sin bloque en la página también sobrevive", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    const name = async (value: string) => { const field = await screen.findByRole("textbox", { name: "Nombre del archivo" }); await user.clear(field); await user.type(field, `${value}{Enter}`); await tick(); };
    await user.click(button("Nuevo archivo")); await name("nuevo.py");
    await write(0, 0, "n = 1");
    await user.click(screen.getByRole("tab", { name: /^main\.py/ }));
    await pick(user, "Más opciones del archivo", /^Renombrar/); await name("mio.py");
    await change(e, "b", "externo");
    await user.click(button("Recargar")); await tick();
    const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabs()).toEqual(["mio.py con cambios", "util.js", "nuevo.py con cambios"]);
    await press("z", { ctrlKey: true });
    expect(tabs()).toEqual(["mio.py con cambios", "util.js", "nuevo.py con cambios"]);
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e)).toEqual(["mio.py|x = 1\ny = 2", "mio.py|externo", "util.js|1 + 1", "|nota = 2", "nuevo.py|n = 1"]);
  });
  it("recargar agrega las pestañas nuevas y quita las que ya no existen, salvo que tengan cambios", async () => {
    const e = makeEditor();
    const { user } = await open(e);
    await write(0, 0, "mío ");
    await act(async () => { e.removeBlocks(["a", "b", "c"]); e.insertBlocks([code("n", "z", "z.go")], "p0", "after"); });
    await user.click(button("Recargar"));
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["main.py con cambios", "z.go"]);
    await user.click(button("Cerrar y aplicar los cambios"));
    expect(codeOf(e)).toContain("main.py|mío x = 1\ny = 2");
  });
});

it("en inglés, los atajos del menú «Más» no llevan nombres de teclas en español (RF-57)", async () => {
  await renderWithI18n(<CodeFileView editor={makeEditor()} blockId="a" settingsOpen={false} readOnly={false} onClose={() => {}} />, "en");
  await userEvent.setup().click(await screen.findByRole("button", { name: "More file options" }));
  const split = await screen.findByRole("menuitem", { name: /^Split/ });
  expect(split.textContent).toContain("Ctrl+");
  expect(split.textContent).not.toContain("Mayús");
});

describe("página bloqueada (solo lectura)", () => {
  it("se lee, se busca y se ejecuta, pero no hay nada que edite", async () => {
    const { user } = await open(makeEditor(), "a", { readOnly: true });
    const box = screen.getByRole("textbox", { name: "Código de main.py" });
    expect(box).toHaveAttribute("aria-readonly", "true");
    expect(box).toHaveAttribute("contenteditable", "false");
    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
    for (const name of ["Nuevo archivo", "Mover fragmento 1", "Acciones del fragmento 1"]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(button("Ejecutar")).toBeInTheDocument();
    await user.click(button("Más opciones del archivo"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual([expect.stringMatching(/^Plegar/), expect.stringMatching(/^Ir a la línea/), "Descargar archivo"]);
    await user.keyboard("{Escape}");
    await press("h", { ctrlKey: true }, screen.getByRole("tab", { selected: true }));
    expect(screen.getByRole("search")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reemplazar" })).toBeNull();
    expect(button("Cerrar")).toBeInTheDocument();
  });
});
