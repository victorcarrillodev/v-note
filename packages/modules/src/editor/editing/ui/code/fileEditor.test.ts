// Motor de la vista de archivo completo (spec 018 §4: RF-46 a RF-51, RF-53, RF-58, RF-60), con ProseMirror real en jsdom.
import { afterEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { AllSelection, TextSelection, type Command } from "prosemirror-state";
import { mergeWithNext, moveFragment, splitFragment, type CodeFragment } from "@vnote/modules/content";
import { createFileEditor, fileFragments, fileStatus, fileText, selectedText, type FileEditor, type FileEditorSettings } from "./fileEditor";
import * as c from "./fileCommands";
import { placeOf, type FileFragment } from "./fileModel";
import type { FileNotice } from "./fileState";

// jsdom no calcula geometría; ProseMirror la pide para colocar la lista y desplazar.
const rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as unknown as { getClientRects: () => unknown; getBoundingClientRect: () => DOMRect }[]) {
  proto.getClientRects = () => [rect];
  proto.getBoundingClientRect = () => rect;
}

let editor: FileEditor;
let notices: FileNotice[];
let separators: Map<string, HTMLElement>;
const labels = { completions: "sugerencias", fold: (n: number) => `plegar ${n}`, unfold: (n: number) => `abrir ${n}`, folded: (n: number) => `${n} líneas` };

function open(texts: (string | FileFragment)[], language = "python", settings: Partial<FileEditorSettings> = {}, host: HTMLElement = document.body.appendChild(document.createElement("div"))) {
  notices = [];
  separators = new Map();
  editor = createFileEditor(host, {
    indent: { kind: "space", size: 2 }, boundaries: true, readOnly: false, label: "Código de a.py", labels,
    onChange: () => {}, onNotice: (n) => notices.push(n), onSeparator: (key, el) => { if (el) separators.set(key, el); else separators.delete(key); }, ...settings,
  });
  editor.show(editor.create(texts.map((t, i) => (typeof t === "string" ? { id: `f${i}`, text: t } : t)), language));
}
afterEach(() => { editor.destroy(); document.body.replaceChildren(); });

const texts = () => fileFragments(editor.view.state).map((f) => f.text);
const ids = () => fileFragments(editor.view.state).map((f) => f.id);
const status = () => fileStatus(editor.view.state);
/** Selecciona de `offset` en el fragmento `index` hasta otro punto. */
const at = (index: number, offset: number, toIndex = index, toOffset = offset) => {
  const { doc, tr } = editor.view.state;
  editor.view.dispatch(tr.setSelection(TextSelection.create(doc, placeOf(doc, index).start + offset, placeOf(doc, toIndex).start + toOffset)));
};
const caret = () => { const { doc, selection } = editor.view.state; const s = status(); return [s.fragment, selection.head - placeOf(doc, s.fragment).start]; };
const press = (key: string, mods: Partial<KeyboardEventInit> = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods });
  editor.view.dom.dispatchEvent(e);
  return e.defaultPrevented;
};
const type = (text: string) => {
  const { from, to } = editor.view.state.selection;
  if (!editor.view.someProp("handleTextInput", (f) => f(editor.view, from, to, text, () => editor.view.state.tr.insertText(text, from, to)))) editor.view.dispatch(editor.view.state.tr.insertText(text, from, to));
};
/** jsdom no trae `DataTransfer`: basta con lo que usa el editor. */
const transfer = (data: Record<string, string> = {}) => ({ data, types: Object.keys(data), files: [], getData: (t: string) => data[t] ?? "", setData: (t: string, v: string) => { data[t] = v; }, clearData: () => { for (const k of Object.keys(data)) delete data[k]; } });
const clipboard = (kind: "copy" | "cut" | "paste", data: Record<string, string> = {}) => {
  const clipboardData = transfer(data);
  editor.view.dom.dispatchEvent(Object.assign(new Event(kind, { bubbles: true, cancelable: true }), { clipboardData }));
  return clipboardData.data;
};
const run = (command: Command) => editor.run(command);
const $ = (selector: string) => [...editor.view.dom.querySelectorAll<HTMLElement>(selector)];

describe("documento", () => {
  it("un nodo por fragmento, con ida y vuelta de ids y textos (también vacíos)", () => {
    const list: CodeFragment[] = [{ id: "a", text: "x\n\n" }, { id: "b", text: "" }, { id: null, text: "\ty" }];
    open(list);
    expect(fileFragments(editor.view.state)).toEqual(list);
    expect(fileText(editor.view.state)).toBe("x\n\n\n\n\ty");
    expect(status()).toMatchObject({ lineCount: 5, changed: false, language: "python", canUndo: false });
  });
  it("línea, columna y fragmento se cuentan en el archivo completo", () => {
    open(["a\nbc", "d", "efg\nh"]);
    at(2, 5);
    expect(status()).toMatchObject({ line: 5, column: 2, fragment: 2 });
    at(1, 0);
    expect(status()).toMatchObject({ line: 3, column: 1, fragment: 1 });
  });
});

describe("límites entre fragmentos (RF-47, RF-58)", () => {
  it("Retroceso al inicio y Supr al final no unen y avisan; en los extremos del archivo no hay aviso", () => {
    open(["ab", "cd"]);
    at(1, 0); expect(press("Backspace")).toBe(true);
    at(0, 2); expect(press("Delete")).toBe(true);
    expect(texts()).toEqual(["ab", "cd"]);
    expect(notices).toEqual([{ type: "boundary" }, { type: "boundary" }]);
    at(0, 0); press("Backspace"); at(1, 2); press("Delete");
    expect(notices).toHaveLength(2);
  });
  it.each(["Backspace", "Delete"])("%s sobre una selección que cruza fragmentos los vacía y conserva", (key) => {
    open(["abc", "medio", "def"]);
    at(0, 1, 2, 2); press(key);
    expect(texts()).toEqual(["a", "", "f"]);
    expect(ids()).toEqual(["f0", "f1", "f2"]);
    expect(caret()).toEqual([0, 1]);
  });
  it("las flechas pasan de un fragmento a otro: arriba y abajo conservan la columna, y con Shift extienden", () => {
    open(["abc\nde", "", "wxyz\nv"]);
    at(2, 3); press("ArrowUp"); expect(caret()).toEqual([1, 0]);
    press("ArrowUp"); expect(caret()).toEqual([0, 6]);
    at(0, 5); press("ArrowDown"); press("ArrowDown"); expect(caret()).toEqual([2, 1]);
    at(2, 0); press("ArrowLeft"); press("ArrowLeft"); expect(caret()).toEqual([0, 6]);
    press("ArrowRight"); press("ArrowRight"); expect(caret()).toEqual([2, 0]);
    at(2, 1); press("ArrowUp", { shiftKey: true }); press("ArrowUp", { shiftKey: true });
    expect(selectedText(editor.view.state)).toBe("e\n\nw");
    at(0, 0); expect(press("ArrowUp")).toBe(false);
  });
  it("arriba y abajo recuerdan la columna al pasar por una línea corta; izquierda sube al final de la línea anterior", () => {
    open(["abcd\n\nefgh", "ij\nklmn"]);
    at(0, 3); press("ArrowDown"); expect(caret()).toEqual([0, 5]);
    press("ArrowDown"); expect(caret()).toEqual([0, 9]);
    press("ArrowDown"); press("ArrowDown"); expect(caret()).toEqual([1, 6]);
    at(0, 6); press("ArrowLeft"); press("ArrowLeft"); expect(caret()).toEqual([0, 4]);
    expect(press("ArrowLeft")).toBe(false); // dentro de la línea se encarga el navegador
  });
  it("al subir a un fragmento que termina plegado, el cursor queda en la línea visible y no lo abre", () => {
    open(["def f():\n  a\n  b", "z"]);
    at(0, 0); run(c.toggleFold);
    at(1, 0); press("ArrowUp");
    expect(caret()).toEqual([0, 0]);
    expect($(".vn-folded")).not.toHaveLength(0);
    press("ArrowDown"); expect(caret()).toEqual([1, 0]);
  });
  it("seleccionar todo y borrar deja los fragmentos vacíos", () => {
    open(["abc", "def"]);
    editor.view.dispatch(editor.view.state.tr.setSelection(new AllSelection(editor.view.state.doc)));
    press("Backspace");
    expect(fileFragments(editor.view.state)).toEqual([{ id: "f0", text: "" }, { id: "f1", text: "" }]);
  });
  it("escribir, Enter o pegar sobre una selección que cruza pone el texto en el primero", () => {
    open(["abc", "def"]);
    at(0, 1, 1, 1); type("X"); expect(texts()).toEqual(["aX", "ef"]);
    at(0, 1, 1, 1); press("Enter"); expect(texts()).toEqual(["a\n", "f"]);
    at(0, 1, 1, 0); clipboard("paste", { "text/plain": "1\r\n2" }); expect(texts()).toEqual(["a1\n2", "f"]);
  });
  it("pegar solo admite texto plano, aunque venga HTML con bloques", () => {
    open(["a"]);
    at(0, 1);
    clipboard("paste", { "text/html": "<pre>x</pre><pre>y</pre>", "text/plain": "x\ny" });
    expect(texts()).toEqual(["ax\ny"]);
    clipboard("paste", { "text/html": "<b>z</b>" });
    expect(texts()).toEqual(["ax\ny"]);
  });
  it("copiar y cortar dan texto plano; cortar no une", () => {
    open(["abc", "def"]);
    at(0, 1, 1, 1);
    expect(clipboard("copy")).toEqual({ "text/plain": "bc\nd" });
    expect(clipboard("cut")).toEqual({ "text/plain": "bc\nd" });
    expect(texts()).toEqual(["a", "ef"]);
  });
  it("arrastrar texto lo mueve entre fragmentos sin crear ni borrar ninguno", () => {
    open(["abc", "def"]);
    const { doc } = editor.view.state;
    at(0, 0, 0, 3);
    editor.view.dispatch(c.dropText(editor.view.state, placeOf(doc, 1).start + 1, "abc", true));
    expect(texts()).toEqual(["", "dabcef"]);
    editor.view.dispatch(c.dropText(editor.view.state, 1, "z", false));
    expect(texts()).toEqual(["z", "dabcef"]);
  });
  it("rechaza cualquier otra transacción que una, borre, cree o cambie de orden los fragmentos", () => {
    open(["ab", "cd"]);
    const { state } = editor.view;
    const second = placeOf(state.doc, 1);
    for (const tr of [state.tr.join(second.start - 1), state.tr.delete(2, second.start + 1), state.tr.delete(0, second.start - 1), state.tr.split(2), state.tr.insert(0, state.doc.child(1))]) editor.view.dispatch(tr);
    expect(editor.view.state.doc.eq(state.doc)).toBe(true);
  });
  it("Retroceso y Supr junto a un salto de línea borran el salto (ahí está el número de línea)", () => {
    open(["a\nb"]);
    at(0, 2); press("Backspace"); expect(texts()).toEqual(["ab"]);
    run(c.goToLine(1)); press("z", { ctrlKey: true });
    at(0, 1); press("Delete"); expect(texts()).toEqual(["ab"]);
  });
  it("Retroceso dentro de un par que ocupa todo el fragmento conserva el fragmento", () => {
    open(["()", "x"]);
    at(0, 1); press("Backspace");
    expect(texts()).toEqual(["", "x"]);
  });
  it("propiedad: con teclas y selecciones al azar los fragmentos nunca cambian", () => {
    fc.assert(fc.property(fc.array(fc.record({ key: fc.constantFrom("Backspace", "Delete", "Enter", "Tab", "x", "(", "paste", "cut"), a: fc.nat(), b: fc.nat() }), { maxLength: 12 }), (steps) => {
      open(["ab\n  c", "", "d\n\ne"], "javascript");
      for (const s of steps) {
        const { doc, tr } = editor.view.state;
        const size = doc.content.size + 1;
        editor.view.dispatch(tr.setSelection(TextSelection.between(doc.resolve(s.a % size), doc.resolve(s.b % size))));
        if (s.key === "paste") clipboard("paste", { "text/plain": "p\nq" });
        else if (s.key === "cut") clipboard("cut");
        else if (s.key.length === 1) type(s.key);
        else press(s.key);
      }
      expect(ids()).toEqual(["f0", "f1", "f2"]);
      editor.destroy();
    }), { numRuns: 60, seed: 18 });
  });
});

describe("dividir, unir y mover fragmentos (RF-49)", () => {
  it("dividir y unir con teclado, con aviso y deshacer", () => {
    open(["a\nb", "c"]);
    at(0, 1); press("Enter", { ctrlKey: true, shiftKey: true });
    expect(fileFragments(editor.view.state)).toEqual([{ id: "f0", text: "a" }, { id: null, text: "b" }, { id: "f1", text: "c" }]);
    expect(caret()).toEqual([1, 0]);
    press("Backspace", { ctrlKey: true, shiftKey: true });
    expect(texts()).toEqual(["a\nb", "c"]);
    expect(notices).toEqual([{ type: "split", total: 3 }, { type: "join", total: 2 }]);
    press("z", { ctrlKey: true }); expect(texts()).toEqual(["a", "b", "c"]);
    press("z", { ctrlKey: true }); expect(texts()).toEqual(["a\nb", "c"]);
    expect(status().changed).toBe(false);
  });
  it("mover con teclado lleva el cursor con el fragmento; en el extremo no hace nada", () => {
    open(["uno", "dos", "tres"]);
    at(2, 2);
    press("ArrowUp", { altKey: true, shiftKey: true });
    expect(ids()).toEqual(["f0", "f2", "f1"]);
    expect(caret()).toEqual([1, 2]);
    press("ArrowUp", { altKey: true, shiftKey: true }); press("ArrowUp", { altKey: true, shiftKey: true });
    expect(ids()).toEqual(["f2", "f0", "f1"]);
    expect(notices).toEqual([{ type: "move", from: 2, to: 1, total: 3 }, { type: "move", from: 1, to: 0, total: 3 }]);
    run(c.moveFragmentTo(0, 2)); expect(ids()).toEqual(["f0", "f1", "f2"]);
    expect(run(c.moveFragmentTo(0, 3))).toBe(false);
  });
  it("mover otro fragmento no mueve el cursor de su texto", () => {
    open(["uno", "dos", "tres"]);
    at(1, 1);
    run(c.moveFragmentTo(0, 2));
    expect(caret()).toEqual([0, 1]);
    expect(texts()).toEqual(["dos", "tres", "uno"]);
  });
  it("un fragmento oculto sigue oculto al moverlo; el nuevo nace visible", () => {
    open([{ id: "a", text: "1\n2", hidden: true }, "x"]);
    at(0, 1); run(c.splitFragmentAtCursor);
    expect(status().fragments.map((f) => f.hidden)).toEqual([true, false, false]);
    run(c.moveFragmentTo(0, 2));
    expect(status().fragments.map((f) => f.hidden)).toEqual([false, false, true]);
  });
  it("propiedad: hace lo mismo que las operaciones del dominio", () => {
    const op = fc.record({ kind: fc.constantFrom("split", "join", "move"), i: fc.nat(), j: fc.nat() });
    fc.assert(fc.property(fc.array(fc.constantFrom("", "a", "a\nb", "\n", "x\n", "\n\ny"), { minLength: 1, maxLength: 4 }), fc.array(op, { maxLength: 6 }), (start, ops) => {
      open(start);
      let list: CodeFragment[] = fileFragments(editor.view.state);
      for (const o of ops) {
        const i = o.i % list.length;
        if (o.kind === "split") { const offset = o.j % (list[i]!.text.length + 1); at(i, offset); run(c.splitFragmentAtCursor); list = splitFragment(list, i, offset); }
        else if (o.kind === "join") { run(c.joinNext(i)); list = mergeWithNext(list, i) ?? list; }
        else { run(c.moveFragmentTo(i, o.j % list.length)); list = moveFragment(list, i, o.j % list.length); }
        expect(fileFragments(editor.view.state)).toEqual(list);
      }
      while (fileStatus(editor.view.state).canUndo) press("z", { ctrlKey: true });
      expect(texts()).toEqual(start);
      editor.destroy();
    }), { numRuns: 80, seed: 18 });
  });
});

describe("edición por líneas (RF-51)", () => {
  it("comenta y descomenta, también con Shift+7 y entre fragmentos", () => {
    open(["  a\n\n    b", "c"]);
    at(0, 0, 1, 1);
    press("/", { ctrlKey: true, shiftKey: true, code: "Digit7" });
    expect(texts()).toEqual(["  # a\n\n  #   b", "# c"]);
    // En Windows con teclado español, Ctrl+Shift+7 suele reportar key="7".
    press("7", { ctrlKey: true, shiftKey: true, code: "Digit7" });
    expect(texts()).toEqual(["  a\n\n    b", "c"]);
    press("/", { ctrlKey: true });
    expect(texts()).toEqual(["  # a\n\n  #   b", "# c"]);
    // AltGr (Ctrl+Alt) no dispara atajos de edición.
    const altGr = new KeyboardEvent("keydown", { key: "}", code: "BracketRight", ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    Object.defineProperty(altGr, "getModifierState", { value: (k: string) => k === "AltGraph" });
    editor.view.dom.dispatchEvent(altGr);
    expect(altGr.defaultPrevented).toBe(false);
    press("/", { ctrlKey: true });
    expect(texts()).toEqual(["  a\n\n    b", "c"]);
  });
  it("una selección que acaba al inicio del fragmento siguiente no lo incluye", () => {
    open(["a", "b"]);
    at(0, 0, 1, 0);
    press("/", { ctrlKey: true });
    expect(texts()).toEqual(["# a", "b"]);
  });
  it("esa misma selección se sangra y se mueve sin tocar el fragmento siguiente", () => {
    open(["1\n2\n3", "4"]);
    at(0, 4, 1, 0);
    press("Tab"); expect(texts()).toEqual(["1\n2\n  3", "4"]);
    press("Tab", { shiftKey: true }); expect(texts()).toEqual(["1\n2\n3", "4"]);
    press("ArrowDown", { altKey: true }); expect(texts()).toEqual(["1\n2\n3", "4"]);
    press("ArrowUp", { altKey: true }); expect(texts()).toEqual(["1\n3\n2", "4"]);
    expect(selectedText(editor.view.state)).toBe("3");
    press("ArrowUp", { altKey: true }); expect(texts()).toEqual(["3\n1\n2", "4"]);
  });
  it("con fragmentos vacíos en medio de la selección no agrega marcas en ellos, y Tab y Alt+flechas no los tocan", () => {
    open(["a", "", "b"]);
    at(0, 0, 2, 1);
    press("Tab"); expect(texts()).toEqual(["  a", "", "  b"]);
    press("Tab", { shiftKey: true }); expect(texts()).toEqual(["a", "", "b"]);
    press("ArrowUp", { altKey: true }); expect(texts()).toEqual(["a", "", "b"]);
    press("/", { ctrlKey: true }); expect(texts()).toEqual(["# a", "", "# b"]);
  });
  it("si solo un fragmento de la selección está comentado, comenta todos en vez de intercambiarlos", () => {
    open(["# a", "b"]);
    at(0, 0, 1, 1);
    press("/", { ctrlKey: true });
    expect(texts()).toEqual(["# # a", "# b"]);
  });
  it("comentarios con cierre, y aviso si el lenguaje no tiene", () => {
    open(["<p>a</p>"], "html");
    press("/", { ctrlKey: true }); expect(texts()).toEqual(["<!-- <p>a</p> -->"]);
    press("/", { ctrlKey: true }); expect(texts()).toEqual(["<p>a</p>"]);
    run(c.setFileLanguage("json"));
    press("/", { ctrlKey: true });
    expect(texts()).toEqual(["<p>a</p>"]);
    expect(notices).toEqual([{ type: "noComment" }]);
  });
  it("mueve líneas sin salir del fragmento y conserva la selección", () => {
    open(["1\n2\n3", "4"]);
    at(0, 2, 0, 3);
    press("ArrowUp", { altKey: true }); expect(texts()).toEqual(["2\n1\n3", "4"]);
    expect(selectedText(editor.view.state)).toBe("2");
    press("ArrowUp", { altKey: true }); expect(texts()).toEqual(["2\n1\n3", "4"]);
    press("ArrowDown", { altKey: true }); press("ArrowDown", { altKey: true }); press("ArrowDown", { altKey: true });
    expect(texts()).toEqual(["1\n3\n2", "4"]);
    expect(selectedText(editor.view.state)).toBe("2");
  });
  it("Tab y Shift+Tab sangran la selección con el tipo y tamaño elegidos", () => {
    open(["a\n\nb", "c"], "python", { indent: { kind: "space", size: 4 } });
    at(0, 0, 0, 4);
    press("Tab"); expect(texts()).toEqual(["    a\n\n    b", "c"]);
    press("Tab", { shiftKey: true }); expect(texts()).toEqual(["a\n\nb", "c"]);
    editor.configure({ indent: { kind: "tab", size: 4 } });
    press("Tab"); expect(texts()).toEqual(["\ta\n\n\tb", "c"]);
    press("Tab", { shiftKey: true }); expect(texts()).toEqual(["a\n\nb", "c"]);
  });
  it("Tab sin selección inserta hasta la siguiente parada, y una selección que acaba al inicio de línea no incluye esa línea", () => {
    open(["abc"], "python", { indent: { kind: "space", size: 4 } });
    at(0, 3); press("Tab"); expect(texts()).toEqual(["abc "]);
    editor.destroy(); open(["a\nb"]);
    at(0, 0, 0, 2); press("Tab"); expect(texts()).toEqual(["  a\nb"]);
  });
  it("Enter sangra con la unidad elegida", () => {
    open(["def f():"], "python", { indent: { kind: "space", size: 4 } });
    at(0, 8); press("Enter"); expect(texts()).toEqual(["def f():\n    "]);
    editor.configure({ indent: { kind: "tab", size: 4 } });
    type("if x:"); press("Enter"); expect(texts()).toEqual(["def f():\n    if x:\n    \t"]);
  });
});

describe("historial propio (RF-53)", () => {
  it("cada archivo deshace lo suyo y conserva su cursor al cambiar de pestaña", () => {
    open(["a"]);
    at(0, 1); type("1");
    const first = editor.view.state;
    editor.show(editor.create([{ id: "z", text: "b" }], "python"));
    press("z", { ctrlKey: true }); expect(texts()).toEqual(["b"]);
    editor.show(first);
    expect(caret()).toEqual([0, 2]);
    press("z", { ctrlKey: true }); expect(texts()).toEqual(["a"]);
    press("y", { ctrlKey: true }); expect(texts()).toEqual(["a1"]);
    press("z", { ctrlKey: true }); press("Z", { ctrlKey: true, shiftKey: true }); expect(texts()).toEqual(["a1"]);
  });
  it("recargar trae la versión de la página y deshacer recupera lo que había (RF-60)", () => {
    open(["a", "b"]);
    at(0, 1); type("mío");
    expect(status().changed).toBe(true);
    run(c.reloadFile([{ id: "f0", text: "de fuera" }], "python"));
    expect(fileFragments(editor.view.state)).toEqual([{ id: "f0", text: "de fuera" }]);
    expect(status().changed).toBe(false);
    press("z", { ctrlKey: true });
    expect(texts()).toEqual(["amío", "b"]);
    expect(status().changed).toBe(true);
    press("z", { ctrlKey: true });
    expect(texts()).toEqual(["a", "b"]);
  });
});

describe("plegar (RF-50)", () => {
  const code = "def f():\n  a\n\n  if x:\n    b\nfin";
  it("pliega por sangría sin cruzar el fragmento y la numeración cuenta lo oculto", () => {
    open([code, "  g"]);
    expect($(".vn-fold").map((b) => b.getAttribute("aria-label"))).toEqual(["plegar 1", "plegar 4"]);
    at(0, 0); press("p", { ctrlKey: true, altKey: true, code: "KeyP" });
    expect($(".vn-fold-count").map((b) => [b.textContent, b.style.counterIncrement])).toEqual([["4 líneas", "vn-line 4"]]);
    expect($(".vn-folded").map((e) => e.textContent).join("")).toBe("\n  a\n\n  if x:\n    b");
    expect($(".vn-line")).toHaveLength(3); // «def», «fin» y «g»
    $(".vn-fold-count")[0]!.click();
    expect($(".vn-folded")).toEqual([]);
  });
  it("desde dentro pliega la región que contiene al cursor y saca el cursor de lo oculto", () => {
    open([code]);
    at(0, code.indexOf("b")); run(c.toggleFold);
    expect($(".vn-fold-count").map((b) => b.textContent)).toEqual(["1 líneas"]);
    expect(status().line).toBe(4);
    expect(run(c.toggleFold)).toBe(true);
    expect($(".vn-folded")).toEqual([]);
  });
  it("ir a línea, buscar o mover el cursor dentro de lo plegado lo abren", () => {
    open([code]);
    for (const go of [c.goToLine(5), c.searchFile("b")]) {
      at(0, 0); run(c.toggleFold); expect($(".vn-folded").length).toBeGreaterThan(0);
      run(go); expect($(".vn-folded")).toEqual([]);
    }
  });
  it("el pliegue sigue a su línea al editar encima, y su nombre dice la línea nueva", () => {
    open([`x\n${code}`]);
    run(c.goToLine(2)); run(c.toggleFold);
    at(0, 1); press("Enter");
    expect($(".vn-fold-count")).toHaveLength(1);
    expect($(".vn-fold")[0]!.getAttribute("aria-label")).toBe("abrir 3");
  });
});

describe("buscar, reemplazar e ir a línea (RF-50)", () => {
  it("recorre las coincidencias de todos los fragmentos dando la vuelta, con o sin mayúsculas", () => {
    open(["Nodo nodo", "NODO"]);
    run(c.searchFile("nodo"));
    expect(status()).toMatchObject({ matches: 3, match: 1 });
    run(c.findMatch(1)); run(c.findMatch(1)); expect(status()).toMatchObject({ match: 3, fragment: 1 });
    run(c.findMatch(1)); expect(status().match).toBe(1);
    run(c.findMatch(-1)); expect(status().match).toBe(3);
    run(c.searchFile("nodo", true)); expect(status().matches).toBe(1);
    expect(run(c.searchFile("no está"))).toBe(false);
    run(c.searchFile("")); expect(status()).toMatchObject({ matches: 0, match: 0 });
    expect($(".vn-match")).toEqual([]);
  });
  it("la búsqueda es literal y no desplaza posiciones con letras especiales", () => {
    open(["İ a.b (x) axb"]);
    run(c.searchFile("A.B")); expect(selectedText(editor.view.state)).toBe("a.b"); expect(status().matches).toBe(1);
    run(c.searchFile("(x)")); expect(selectedText(editor.view.state)).toBe("(x)");
  });
  it("reemplaza una y pasa a la siguiente; reemplazar todo es un solo paso al deshacer", () => {
    open(["a a", "ba"]);
    run(c.searchFile("a")); run(c.replaceMatch("aa"));
    expect(texts()).toEqual(["aa a", "ba"]);
    expect(status().match).toBe(3);
    run(c.replaceAllMatches("$&"));
    expect(texts()).toEqual(["$&$& $&", "b$&"]);
    expect(notices).toEqual([{ type: "replace", count: 4 }]);
    press("z", { ctrlKey: true }); expect(texts()).toEqual(["aa a", "ba"]);
  });
  it("ir a línea cuenta el archivo completo y fuera de rango va al extremo", () => {
    open(["1\n2", "3\n4"]);
    for (const [n, line] of [[3, 3], [4, 4], [99, 4], [0, 1], [-5, 1], [NaN, 1]] as const) { run(c.goToLine(n)); expect(status()).toMatchObject({ line, column: 1 }); }
  });
});

describe("dibujo", () => {
  it("un número por línea, la línea actual solo sin selección, y separadores que se pueden quitar", () => {
    open(["a\nb", "c"]);
    expect($(".vn-line")).toHaveLength(3);
    expect($(".vn-line-active")).toHaveLength(1);
    at(0, 0, 0, 1); expect($(".vn-line-active")).toHaveLength(0);
    expect([...separators.keys()]).toEqual(["f0", "f1"]);
    expect(separators.get("f1")!.nextElementSibling!.textContent).toBe("c");
    editor.configure({ boundaries: false });
    expect(separators.size).toBe(0);
  });
  it("mover, dividir y unir mantienen un separador vivo por fragmento; con uno solo no se pinta", () => {
    open(["a\nb", "c"]);
    const check = () => { const { fragments } = status(); expect([...separators.keys()].sort()).toEqual(fragments.map((f) => f.key).sort()); for (const el of separators.values()) expect(el.isConnected).toBe(true); };
    run(c.moveFragmentTo(0, 1)); check();
    at(1, 1); run(c.splitFragmentAtCursor); check();
    press("z", { ctrlKey: true }); check();
    run(c.joinNext(0));
    expect(separators.size).toBe(0);
  });
  it("muestra el arrastre de un fragmento y lo quita", () => {
    open(["a", "b", "c"]);
    run(c.showDrag({ from: 0, to: 2 }));
    expect($(".vn-fragment-dragged").map((e) => e.textContent)).toEqual(["a"]);
    expect($(".vn-drop-after").map((e) => e.textContent)).toEqual(["c"]);
    run(c.showDrag(null)); expect($(".vn-fragment-dragged")).toEqual([]);
  });
  it("Enter no vuelve a crear los números de las demás líneas", () => {
    open(["a\n  b\n".repeat(20)]);
    const before = new Set($(".vn-line"));
    at(0, 1); press("Enter");
    const after = $(".vn-line");
    expect(after).toHaveLength(42);
    expect(after.filter((e) => !before.has(e)).length).toBeLessThan(6); // solo junto al cambio
  });
});

describe("solo lectura y accesibilidad (RF-56)", () => {
  it("no edita, pero pliega y busca", () => {
    open(["a:\n  b"], "python", { readOnly: true });
    expect(editor.view.dom.getAttribute("aria-readonly")).toBe("true");
    expect(editor.view.dom.getAttribute("contenteditable")).toBe("false");
    for (const [key, mods] of [["Backspace", {}], ["Tab", {}], ["/", { ctrlKey: true }], ["Enter", { ctrlKey: true, shiftKey: true }]] as const) expect(press(key, mods)).toBe(false);
    clipboard("paste", { "text/plain": "x" });
    expect(texts()).toEqual(["a:\n  b"]);
    press("p", { ctrlKey: true, altKey: true, code: "KeyP" }); expect($(".vn-folded").length).toBeGreaterThan(0);
    run(c.searchFile("b")); expect(status().match).toBe(1);
  });
  it("es un cuadro de texto con nombre y descripción", () => {
    open(["a"], "python", { describedBy: "ayuda" });
    const { dom } = editor.view;
    expect([dom.getAttribute("role"), dom.getAttribute("aria-multiline"), dom.getAttribute("aria-label"), dom.getAttribute("aria-describedby"), dom.tabIndex]).toEqual(["textbox", "true", "Código de a.py", "ayuda", 0]);
  });
  it("el autocompletado vive en el diálogo, se anuncia y closeCompletions dice si estaba abierto", () => {
    const dialog = document.body.appendChild(document.createElement("div"));
    dialog.setAttribute("role", "dialog");
    open(["total = 1", "tot"], "python", {}, dialog.appendChild(document.createElement("div")));
    at(1, 3); type("a");
    const list = dialog.querySelector(".vn-code-complete")!;
    expect(list.textContent).toBe("total"); // un nombre del otro fragmento
    const { dom } = editor.view;
    expect(dom.getAttribute("aria-controls")).toBe(list.id);
    expect(document.getElementById(dom.getAttribute("aria-activedescendant")!)!.getAttribute("aria-selected")).toBe("true");
    expect(editor.closeCompletions()).toBe(true);
    expect(editor.closeCompletions()).toBe(false);
    expect(dom.hasAttribute("aria-activedescendant")).toBe(false);
    expect(document.querySelector(".vn-code-complete")).toBeNull();
  });
  it("con la lista abierta, Tab completa en vez de sangrar", () => {
    open(["total = 1\ntot"]);
    at(0, 13); type("a"); press("Tab");
    expect(texts()).toEqual(["total = 1\ntotal"]);
  });
  it("avisa de cada cambio, también del cursor", () => {
    const onChange = vi.fn();
    open(["ab"], "python", { onChange } as never);
    onChange.mockClear();
    at(0, 1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
