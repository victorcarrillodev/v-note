// Spec 018 §4 (RF-37 a RF-44 y RF-55): cabecera del bloque de código sobre un editor real.
import { useEffect, useReducer } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BlockNoteEditor } from "@blocknote/core";
import { TextSelection } from "prosemirror-state";
import { RunnerProvider, type RunnerApi, type RunResult } from "@vnote/modules/runner/ui";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { CodeBlockView } from "./CodeBlock";
import { CodeViewContext, type OpenCodeView } from "./code/CodeViewContext";
import { schema } from "./schema";

const code = (id: string, content: string, file = "", over: object = {}) => ({ id, type: "codeBlock" as const, props: { language: "python", file, ...over }, content });
const para = (id: string, content = id) => ({ id, type: "paragraph" as const, content });
const PAGE = [para("p0"), code("a", "x = 1", "main.py"), para("p1"), code("b", "print(x)", "main.py"), code("c", "1 + 1", "util.js", { language: "javascript" }), code("solo", "2")];

const hosts: HTMLElement[] = [];
const makeEditor = (blocks: object[] = PAGE) => {
  const editor = BlockNoteEditor.create({ schema, initialContent: blocks as never });
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  editor.mount(host);
  return editor;
};
type Editor = ReturnType<typeof makeEditor>;
const props = (e: Editor, id: string) => e.getBlock(id)!.props as { file: string; language: string; hidden: boolean };
const textOf = (e: Editor, id: string) => (e.getBlock(id)!.content as { text: string }[]).map((c) => c.text).join("");

const ok: RunResult = { ok: true, stdout: "", stderr: "", ms: 5 };
/** Como en la página: BlockNote vuelve a pintar el bloque al cambiar sus propiedades. */
function Live({ e, id }: { e: Editor; id: string }) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => e.onChange(refresh), [e]);
  return <CodeBlockView block={e.getBlock(id) as never} editor={e as never} contentRef={(node) => { if (node) node.textContent = textOf(e, id); }} />;
}
async function show(e: Editor, id: string, { runner, open = null }: { runner?: RunnerApi["run"]; open?: OpenCodeView | null } = {}) {
  await renderWithI18n(<CodeViewContext value={open}><RunnerProvider value={{ run: runner ?? (async () => ok) }}><Live e={e} id={id} /></RunnerProvider></CodeViewContext>);
  return { user: userEvent.setup() };
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const visibleCode = () => document.querySelector("[data-code-content]")!.closest("[hidden]") === null;
const caretIn = (e: Editor) => e.getTextCursorPosition().block.id;

afterEach(() => { hosts.splice(0).forEach((h) => h.remove()); vi.restoreAllMocks(); });

describe("menú de archivos (RF-39 a RF-41)", () => {
  it("ofrece «Independiente», los archivos con su lenguaje y fragmentos, y «Nuevo archivo…»", async () => {
    const { user } = await show(makeEditor(), "solo");
    await user.click(button("Archivo del bloque: Independiente"));
    expect(screen.getAllByRole("menuitemradio").map((m) => [m.textContent, m.getAttribute("aria-checked")])).toEqual([
      ["Independiente", "true"], ["main.py Python · 2 fragmentos", "false"], ["util.js JavaScript · 1 fragmento", "false"],
    ]);
    expect(screen.getByRole("menuitem", { name: "Nuevo archivo…" })).toBeInTheDocument();
  });

  it("elegir un archivo asigna el bloque y adopta su lenguaje; «Independiente» lo separa", async () => {
    const e = makeEditor();
    const { user } = await show(e, "solo");
    await user.click(button(/^Archivo del bloque/));
    await user.click(screen.getByRole("menuitemradio", { name: /^util.js/ }));
    expect(props(e, "solo")).toMatchObject({ file: "util.js", language: "javascript" });
    expect(screen.getByText("util.js · 2/2")).toBeInTheDocument();
    await user.click(button("Archivo del bloque: util.js · 2/2"));
    await user.click(screen.getByRole("menuitemradio", { name: "Independiente" }));
    expect(props(e, "solo").file).toBe("");
  });

  it("un archivo nuevo toma el lenguaje de su extensión y devuelve el foco al menú", async () => {
    const e = makeEditor();
    const { user } = await show(e, "solo");
    await user.click(button(/^Archivo del bloque/));
    await user.click(screen.getByRole("menuitem", { name: "Nuevo archivo…" }));
    const field = screen.getByRole("textbox", { name: "Nombre del archivo" });
    await waitFor(() => expect(field).toHaveFocus());
    await user.type(field, "tipos.ts{Enter}");
    expect(props(e, "solo")).toMatchObject({ file: "tipos.ts", language: "typescript" });
    await waitFor(() => expect(button("Archivo del bloque: tipos.ts · 1/1")).toHaveFocus());
  });

  it("un nombre vacío o repetido se explica y no se guarda; Esc cancela", async () => {
    const e = makeEditor();
    const { user } = await show(e, "solo");
    await user.click(button(/^Archivo del bloque/));
    await user.click(screen.getByRole("menuitem", { name: "Nuevo archivo…" }));
    const field = screen.getByRole("textbox", { name: "Nombre del archivo" });
    await waitFor(() => expect(field).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Escribe un nombre para el archivo.");
    await user.type(field, "Main.py{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Ya hay un archivo llamado «Main.py» en esta página.");
    expect(field).toHaveAccessibleDescription("Ya hay un archivo llamado «Main.py» en esta página.");
    expect(field).toHaveFocus();
    await user.keyboard("{Enter}"); // insistir no lo acepta
    expect(field).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(props(e, "solo").file).toBe("");
    await waitFor(() => expect(button("Archivo del bloque: Independiente")).toHaveFocus());
  });

  it("al perder el foco se guarda un nombre válido y se descarta uno que no vale", async () => {
    const e = makeEditor();
    const { user } = await show(e, "solo");
    for (const [typed, expected] of [["main.py", ""], ["otro.py", "otro.py"]] as const) {
      await user.click(button(/^Archivo del bloque/));
      await user.click(screen.getByRole("menuitem", { name: "Nuevo archivo…" }));
      const field = screen.getByRole("textbox", { name: "Nombre del archivo" });
      await waitFor(() => expect(field).toHaveFocus());
      await user.type(field, typed);
      await user.click(button("Colapsar código"));
      await user.click(button("Expandir código"));
      expect(props(e, "solo").file).toBe(expected);
    }
  });

  it("renombrar cambia todos los fragmentos, también los ocultos, y se deshace en un solo paso", async () => {
    const e = makeEditor([code("a", "x = 1", "main.py"), code("b", "x", "main.py", { hidden: true }), para("p")]);
    const { user } = await show(e, "a");
    await user.click(button("Más opciones del código"));
    await user.click(screen.getByRole("menuitem", { name: "Renombrar archivo…" }));
    const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Nombre del archivo" });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field.value.slice(field.selectionStart!, field.selectionEnd!)).toBe("main.py");
    await user.keyboard("app.py{Enter}");
    expect([props(e, "a").file, props(e, "b").file]).toEqual(["app.py", "app.py"]);
    act(() => { e.undo(); });
    expect([props(e, "a").file, props(e, "b").file]).toEqual(["main.py", "main.py"]);
  });
});

describe("ejecutar (RF-37 y RF-38)", () => {
  it("el botón corre el archivo completo y el menú, el fragmento o el archivo; todo incluye los ocultos", async () => {
    const e = makeEditor([code("a", "x = 1", "main.py", { hidden: true }), code("b", "print(x)", "main.py")]);
    const run = vi.fn(async () => ok);
    const { user } = await show(e, "b", { runner: run });
    const ran = () => (run.mock.calls.at(-1) as unknown[])[1];
    await user.click(button("Ejecutar"));
    expect(ran()).toBe("x = 1\nprint(x)");
    await user.click(await screen.findByRole("button", { name: "Opciones de ejecución" }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Ejecutar este fragmento", "Ejecutar archivo completo", "Descargar archivo"]);
    await user.click(screen.getByRole("menuitem", { name: "Ejecutar este fragmento" }));
    expect(ran()).toBe("print(x)");
    await user.click(await screen.findByRole("button", { name: "Opciones de ejecución" }));
    await user.click(screen.getByRole("menuitem", { name: "Ejecutar archivo completo" }));
    expect(ran()).toBe("x = 1\nprint(x)");
  });

  it("la descarga incluye los fragmentos ocultos", async () => {
    const e = makeEditor([code("a", "x = 1", "main.py", { hidden: true }), code("b", "print(x)", "main.py")]);
    let saved = "";
    vi.stubGlobal("Blob", class { constructor(parts: string[]) { saved = parts.join(""); } });
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { user } = await show(e, "b");
    await user.click(button("Opciones de ejecución"));
    await user.click(screen.getByRole("menuitem", { name: "Descargar archivo" }));
    expect(saved).toBe("x = 1\nprint(x)");
    vi.unstubAllGlobals();
  });

  it("con teclado desde el menú, el foco pasa a «Detener» y al terminar vuelve a «Ejecutar»", async () => {
    let finish!: (r: RunResult) => void;
    const { user } = await show(makeEditor(), "a", { runner: () => new Promise((r) => { finish = r; }) });
    act(() => button("Opciones de ejecución").focus());
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(button("Detener")).toHaveFocus());
    await act(async () => finish(ok));
    await waitFor(() => expect(button("Ejecutar")).toHaveFocus());
  });

  it("si el código termina antes de que «Detener» reciba el foco, tampoco se pierde", async () => {
    let finish!: (r: RunResult) => void;
    const { user } = await show(makeEditor(), "a", { runner: () => new Promise((r) => { finish = r; }) });
    await user.click(button("Opciones de ejecución"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Ejecutar archivo completo" }));
    // Dentro de `act` no se dibuja: el temporizador del foco salta entre el fin de la ejecución y la vuelta de «Ejecutar».
    await act(async () => { finish(ok); await new Promise((r) => setTimeout(r, 10)); });
    await waitFor(() => expect(button("Ejecutar")).toHaveFocus());
  });

  it("al terminar no quita el foco de otro lugar", async () => {
    let finish!: (r: RunResult) => void;
    const { user } = await show(makeEditor(), "a", { runner: () => new Promise((r) => { finish = r; }) });
    await user.click(button("Ejecutar"));
    await waitFor(() => expect(button("Detener")).toHaveFocus());
    act(() => button("Más opciones del código").focus());
    await act(async () => { finish(ok); await new Promise((r) => setTimeout(r, 10)); });
    expect(button("Más opciones del código")).toHaveFocus();
  });
});

describe("colapsar y ocultar (RF-43, RF-44 y RF-55)", () => {
  it("colapsar esconde el código sin desmontarlo, dice cuántas líneas hay y no se guarda", async () => {
    const e = makeEditor([code("a", "1\n2\n3")]);
    const { user } = await show(e, "a");
    const node = document.querySelector("[data-code-content]");
    await user.click(button("Colapsar código"));
    expect(button("Expandir código")).toHaveAttribute("aria-expanded", "false");
    expect(visibleCode()).toBe(false);
    expect(document.querySelector("[data-code-content]")).toBe(node);
    expect(screen.getByText("3 líneas")).toBeInTheDocument();
    expect(props(e, "a").hidden).toBe(false);
  });

  it("ejecutar un bloque colapsado lo expande para ver la salida", async () => {
    const { user } = await show(makeEditor(), "solo");
    await user.click(button("Colapsar código"));
    await user.click(button("Ejecutar"));
    expect(visibleCode()).toBe(true);
  });

  it("si el cursor entra en un bloque colapsado, se expande", async () => {
    const e = makeEditor();
    e.setTextCursorPosition("p0");
    const { user } = await show(e, "a");
    await user.click(button("Colapsar código"));
    act(() => e.setTextCursorPosition("a"));
    expect(visibleCode()).toBe(true);
  });

  it("ocultar se guarda, deja una fila con «Mostrar» y mueve el foco; mostrar lo revierte", async () => {
    const e = makeEditor();
    const { user } = await show(e, "a");
    await user.click(button("Más opciones del código"));
    await user.click(screen.getByRole("menuitem", { name: "Ocultar fragmento" }));
    expect(props(e, "a").hidden).toBe(true);
    expect(visibleCode()).toBe(false);
    expect(screen.getByText("main.py · 1/2 · oculto")).toBeInTheDocument();
    await waitFor(() => expect(button("Mostrar main.py, fragmento 1 de 2")).toHaveFocus());
    await user.click(button("Mostrar main.py, fragmento 1 de 2"));
    expect(props(e, "a").hidden).toBe(false);
    expect(visibleCode()).toBe(true);
    await waitFor(() => expect(button("Colapsar código")).toHaveFocus());
  });

  it("un bloque independiente no ofrece ocultar ni renombrar", async () => {
    await show(makeEditor(), "solo");
    expect(screen.queryByRole("button", { name: "Más opciones del código" })).toBeNull();
  });

  it("el cursor salta los fragmentos ocultos seguidos en el sentido del movimiento", async () => {
    const e = makeEditor([para("p0"), code("a", "1", "m.py", { hidden: true }), code("b", "2", "m.py", { hidden: true }), para("p1")]);
    e.setTextCursorPosition("p0");
    await show(e, "a");
    act(() => e.setTextCursorPosition("a"));
    expect(caretIn(e)).toBe("p1");
    act(() => e.setTextCursorPosition("a"));
    expect(caretIn(e)).toBe("p0");
  });

  it("al ocultar el fragmento donde está el cursor, este sale de él", async () => {
    const e = makeEditor();
    e.transact((tr) => tr.setSelection(TextSelection.near(tr.doc.resolve(1))));
    e.setTextCursorPosition("a");
    await show(e, "a");
    await act(async () => { e.updateBlock("a", { props: { hidden: true } } as never); });
    expect(caretIn(e)).toBe("p1");
  });
});

describe("vista completa y página bloqueada (RF-42)", () => {
  it("sin la vista conectada no hay ningún acceso a ella", async () => {
    const { user } = await show(makeEditor(), "a");
    expect(screen.queryByRole("button", { name: "Abrir archivo completo" })).toBeNull();
    await user.click(button("Más opciones del código"));
    expect(screen.queryByRole("menuitem", { name: "Ajustes del código…" })).toBeNull();
  });

  it("botón, doble clic en la etiqueta y «Ajustes del código…» abren con el id del bloque", async () => {
    const open = vi.fn();
    const { user } = await show(makeEditor(), "a", { open });
    await user.click(button("Abrir archivo completo"));
    await user.dblClick(screen.getByText("main.py · 1/2"));
    await user.click(button("Más opciones del código"));
    await user.click(screen.getByRole("menuitem", { name: "Ajustes del código…" }));
    expect(open.mock.calls).toEqual([["a"], ["a"], ["a", { settings: true }]]);
  });

  it("bloqueada: se lee, se ejecuta, se copia y se descarga, pero no se cambia nada", async () => {
    const e = makeEditor();
    e.isEditable = false;
    await show(e, "a");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("Python")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Archivo del bloque/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Más opciones del código" })).toBeNull();
    for (const name of ["Colapsar código", "Ejecutar", "Opciones de ejecución", "Copiar código"]) expect(button(name)).toBeEnabled();
  });

  it("bloqueada: «Mostrar» enseña un fragmento oculto sin guardarlo", async () => {
    const e = makeEditor([code("a", "x = 1", "main.py", { hidden: true }), para("p")]);
    e.isEditable = false;
    const { user } = await show(e, "a");
    await user.click(button(/^Mostrar/));
    expect(visibleCode()).toBe(true);
    expect(props(e, "a").hidden).toBe(true);
  });
});
