// Spec 018 §4 (RF-47/49/53/58/59/60): aplicar la vista de archivo completo sobre un editor real.
import { describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { BlockNoteEditor } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { withCollaboration } from "@blocknote/core/yjs";
import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import fc from "fast-check";
import { TextSelection, type Command } from "prosemirror-state";
import { redo, undo } from "prosemirror-history";
import { codeFileOf, currentCodeFile, groupCodeFiles, mergeWithNext, moveFragment, splitFragment, type Block, type CodeFile, type CodeFragment } from "@vnote/modules/content";
import type { LooseEditor } from "../looseEditor";
import { schema } from "../schema";
import { applyCodeFiles } from "./applyCodeFiles";
import * as commands from "./fileCommands";
import { createFileEditor, fileFragments } from "./fileEditor";
import { baseOf, placeOf } from "./fileModel";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;

type Node = { id: string; type: string; props?: object; content?: string; children?: Node[] };
const code = (id: string, content: string, over: object = {}, children: Node[] = []): Node => ({ id, type: "codeBlock", props: { language: "python", file: "m.py", ...over }, content, children });
const para = (id: string, content = id): Node => ({ id, type: "paragraph", content });
const image: Node = { id: "img", type: "image", props: { url: "https://x.test/a.png", name: "a.png" } };
const PAGE = [para("p0"), code("a", "1\n2"), para("p1"), code("b", "3", { hidden: true }), image, code("c", "4"), para("p2")];

function mounted(options: object): LooseEditor {
  const editor = BlockNoteEditor.create({ schema, ...options } as never);
  render(<BlockNoteView editor={editor} />); // las columnas solo se pintan con React
  return editor;
}
const make = (blocks: Node[] = PAGE) => mounted({ initialContent: blocks });

const pageOf = (e: LooseEditor) => e.document as Block[];
const outline = (list: Block[]): unknown[] => list.map((b) => (b.children.length ? [b.id, outline(b.children)] : b.id));
const file = (e: LooseEditor, name = "m.py"): CodeFile => groupCodeFiles(pageOf(e)).get(name)!;
const texts = (e: LooseEditor, name = "m.py") => groupCodeFiles(pageOf(e)).get(name)?.parts.map((p) => p.text);
const edit = (id: string, text: string) => (f: readonly CodeFragment[]) => f.map((x) => (x.id === id ? { ...x, text } : x));
const change = (opened: CodeFile, how: (f: readonly CodeFragment[]) => CodeFragment[]) => ({ opened, fragments: how(opened.parts) });
const snapshot = (e: LooseEditor) => JSON.stringify(e.document);

/** Aplica y comprueba que un solo Deshacer devuelve la página como estaba, y Rehacer lo aplicado. */
function apply(e: LooseEditor, ...changes: Parameters<typeof applyCodeFiles>[1]) {
  const before = snapshot(e);
  act(() => applyCodeFiles(e, changes));
  const after = snapshot(e);
  act(() => e.undo());
  expect(snapshot(e)).toBe(before);
  act(() => e.redo());
  expect(snapshot(e)).toBe(after);
}

describe("applyCodeFiles", () => {
  it("sin cambios no crea ninguna transacción", () => {
    const e = make();
    const changed = vi.fn();
    e.onChange(changed);
    const doc = e.prosemirrorState.doc;
    applyCodeFiles(e, [change(file(e), (f) => [...f]), { ...change(file(e), (f) => [...f]), name: "m.py", language: "python" }]);
    expect(e.prosemirrorState.doc).toBe(doc);
    expect(changed).not.toHaveBeenCalled();
  });

  it("editar cambia solo ese fragmento y vaciarlo conserva su bloque (RF-47/58)", () => {
    const e = make();
    apply(e, change(file(e), (f) => edit("a", "")(edit("b", "x = 1\n\n\ty")(f))));
    expect(texts(e)).toEqual(["", "x = 1\n\n\ty", "4"]);
    expect(e.getBlock("b").props.hidden).toBe(true);
    expect(outline(pageOf(e)).slice(0, 7)).toEqual(["p0", "a", "p1", "b", "img", "c", "p2"]);
  });

  it("dividir inserta un bloque del mismo archivo y lenguaje junto al original (RF-49)", () => {
    const e = make();
    apply(e, change(file(e), (f) => splitFragment(f, 0, 1)));
    expect(texts(e)).toEqual(["1", "2", "3", "4"]);
    expect(pageOf(e)[2]).toMatchObject({ type: "codeBlock", props: { file: "m.py", language: "python", hidden: false } });
    expect(pageOf(e)[3]!.id).toBe("p1");
  });

  it("unir quita solo el bloque sobrante (RF-49)", () => {
    const e = make();
    apply(e, change(file(e), (f) => mergeWithNext(f, 0)!));
    expect(texts(e)).toEqual(["1\n2\n3", "4"]);
    expect(outline(pageOf(e)).slice(0, 6)).toEqual(["p0", "a", "p1", "img", "c", "p2"]);
  });

  it("reordenar mueve los fragmentos con su id y sus props; los párrafos y la imagen no se mueven (RF-49)", () => {
    const e = make();
    apply(e, change(file(e), (f) => moveFragment(f, 1, 0)));
    expect(outline(pageOf(e)).slice(0, 7)).toEqual(["p0", "b", "p1", "a", "img", "c", "p2"]);
    expect(texts(e)).toEqual(["3", "1\n2", "4"]);
    expect([e.getBlock("b").props.hidden, e.getBlock("a").props.hidden]).toEqual([true, false]);
  });

  it("todo a la vez: editar, dividir, unir y reordenar", () => {
    const e = make();
    apply(e, change(file(e), (f) => moveFragment(splitFragment(mergeWithNext(edit("c", "44")(f), 1)!, 0, 1), 2, 0)));
    expect(texts(e)).toEqual(["3\n44", "1", "2"]);
    expect(pageOf(e).filter((b) => b.type !== "codeBlock").map((b) => b.id).slice(0, 4)).toEqual(["p0", "p1", "img", "p2"]);
  });

  describe("fragmentos anidados y en columnas", () => {
    const columns = (): Node[] => [
      { id: "cl", type: "columnList", children: [{ id: "c1", type: "column", children: [code("a", "1"), para("x")] }, { id: "c2", type: "column", children: [para("y"), code("b", "2")] }] },
      para("fin"),
    ];
    it("reordenar entre columnas no mueve las columnas ni lo demás", () => {
      const e = make(columns());
      apply(e, change(file(e), (f) => moveFragment(f, 0, 1)));
      expect(outline(pageOf(e))[0]).toEqual(["cl", [["c1", ["b", "x"]], ["c2", ["y", "a"]]]]);
    });
    it("unir entre columnas deja el resto de cada columna", () => {
      const e = make(columns());
      apply(e, change(file(e), (f) => mergeWithNext(f, 0)!));
      expect(texts(e)).toEqual(["1\n2"]);
      expect(outline(pageOf(e))[0]).toEqual(["cl", [["c1", ["a", "x"]], ["c2", ["y"]]]]);
    });
    it("unir el único bloque de una columna no pierde lo demás", () => {
      const e = make([{ id: "cl", type: "columnList", children: [{ id: "c1", type: "column", children: [para("x"), code("a", "1")] }, { id: "c2", type: "column", children: [code("b", "2")] }] }, para("fin")]);
      apply(e, change(file(e), (f) => mergeWithNext(f, 0)!));
      expect(texts(e)).toEqual(["1\n2"]);
      expect(JSON.stringify(outline(pageOf(e)))).toContain('"x"');
      e.prosemirrorState.doc.check();
    });
    it("los hijos se quedan en su lugar al reordenar y suben al unir", () => {
      const nested = [code("a", "1", {}, [para("x"), code("b", "2", {}, [para("y")])]), para("fin")];
      const moved = make(nested);
      apply(moved, change(file(moved), (f) => moveFragment(f, 0, 1)));
      expect(outline(pageOf(moved))[0]).toEqual(["b", ["x", ["a", ["y"]]]]);
      const joined = make(nested);
      apply(joined, change(file(joined), (f) => mergeWithNext(f, 0)!));
      expect(outline(pageOf(joined))[0]).toEqual(["a", ["x", "y"]]);
    });
    it("eliminar un fragmento y otro anidado en él conserva los hijos de ambos", () => {
      const e = make([code("z", "0"), code("a", "1", {}, [para("x"), code("b", "2", {}, [para("y")])]), para("fin")]);
      apply(e, change(file(e), (f) => mergeWithNext(mergeWithNext(f, 0)!, 0)!));
      expect(outline(pageOf(e)).slice(0, 4)).toEqual(["z", "x", "y", "fin"]);
    });
  });

  describe("nombre, lenguaje y archivos nuevos (RF-59)", () => {
    it("renombrar cambia todos los fragmentos, también los ocultos y los nuevos", () => {
      const e = make();
      apply(e, { ...change(file(e), (f) => splitFragment(f, 0, 1)), name: "app.ts", language: "typescript" });
      expect(texts(e)).toBeUndefined();
      expect(texts(e, "app.ts")).toEqual(["1", "2", "3", "4"]);
      expect(pageOf(e).filter((b) => b.type === "codeBlock").every((b) => b.props.language === "typescript")).toBe(true);
      expect(e.getBlock("b").props.hidden).toBe(true);
    });
    it("un archivo nuevo queda al final, antes de la línea vacía si la hay, también sin texto", () => {
      const nuevo = (name: string, text: string) => ({ opened: { name, language: "javascript", parts: [] }, fragments: [{ id: null, text }] });
      const e = make([para("p0"), para("vacío", "")]);
      apply(e, nuevo("uno.js", ""), nuevo("dos.js", "2"));
      expect(pageOf(e).slice(0, 4).map((b) => b.props.file ?? b.id)).toEqual(["p0", "uno.js", "dos.js", "vacío"]);
      expect(texts(e, "uno.js")).toEqual([""]);
      expect(file(e, "dos.js").language).toBe("javascript");
    });
    it("un independiente editado sigue siéndolo; al dividirlo pasa a ser un archivo con un nombre libre", () => {
      const e = make([code("s", "1\n2", { file: "" }), code("m", "0", { file: "main.py" }), para("fin")]);
      const opened = () => codeFileOf(pageOf(e), "s")!;
      apply(e, change(opened(), edit("s", "1\n3")));
      expect(e.getBlock("s").props.file).toBe("");
      apply(e, change(opened(), (f) => splitFragment(f, 0, 1)));
      expect(texts(e, "main2.py")).toEqual(["1", "3"]);
      expect(texts(e, "main.py")).toEqual(["0"]);
    });
  });

  it("dos archivos a la vez son un solo paso de Deshacer (RF-53)", () => {
    const e = make([...PAGE, code("u", "u", { file: "util.js", language: "javascript" }), code("v", "v", { file: "util.js", language: "javascript" })]);
    apply(e, change(file(e), (f) => moveFragment(edit("a", "uno")(f), 0, 2)), { ...change(file(e, "util.js"), (f) => mergeWithNext(f, 0)!), name: "lib.js" });
    expect(texts(e)).toEqual(["3", "4", "uno"]);
    expect(texts(e, "lib.js")).toEqual(["u\nv"]);
  });

  it("solo escribe lo que cambió la persona: lo cambiado, agregado o borrado fuera se respeta (RF-60)", () => {
    const e = make();
    const opened = file(e);
    e.updateBlock("a", { content: "de fuera" });
    e.removeBlocks(["c"]);
    e.insertBlocks([code("d", "nuevo de fuera")], "p2", "after");
    applyCodeFiles(e, [change(opened, edit("b", "mío"))]);
    expect(texts(e)).toEqual(["de fuera", "mío", "nuevo de fuera"]);
    applyCodeFiles(e, [change(opened, edit("c", "mi 4"))]); // el bloque ya no está: su texto no se pierde
    expect(texts(e)).toEqual(["de fuera", "mío", "mi 4", "nuevo de fuera"]);
  });

  it("propiedad: editar, dividir, unir, mover, recargar, deshacer y rehacer en cualquier orden no pierde lo agregado fuera ni lo que hay en la vista", () => {
    const op = fc.record({ kind: fc.constantFrom("type", "split", "join", "move", "outside", "outside", "reload", "undo", "undo", "redo"), i: fc.nat(), j: fc.nat() });
    fc.assert(fc.property(fc.array(op, { maxLength: 14 }), (ops) => {
      const e = BlockNoteEditor.create({ schema, initialContent: PAGE as never }) as unknown as LooseEditor;
      const mount = document.createElement("div");
      e.mount(mount);
      const engine = createFileEditor(document.createElement("div"), { indent: { kind: "space", size: 2 }, boundaries: true, readOnly: false, label: "", labels: { completions: "", fold: String, unfold: String, folded: String }, onChange: () => {}, onNotice: () => {}, onSeparator: () => {} });
      let state = engine.create(file(e).parts, "python", file(e));
      const run = (command: Command) => command(state, (tr) => { state = state.apply(tr); });
      const outside: string[] = [];
      ops.forEach(({ kind, i, j }, n) => {
        const { doc } = state;
        const at = placeOf(doc, i % doc.childCount);
        const pos = at.start + (j % (at.node.content.size + 1));
        if (kind === "type") state = state.apply(state.tr.insertText(`<${n}>`, pos));
        if (kind === "split") { state = state.apply(state.tr.setSelection(TextSelection.create(doc, pos))); run(commands.splitFragmentAtCursor); }
        if (kind === "join") run(commands.joinNext(at.index));
        if (kind === "move") run(commands.moveFragmentTo(at.index, j % doc.childCount));
        if (kind === "outside") { const mark = String.fromCharCode(0x4e00 + n); /* una letra única: dividir no la parte */ outside.push(mark); e.insertBlocks([code(`n${n}`, mark)], ["p0", "p1", "img", "p2"][i % 4]!, "after"); }
        if (kind === "reload") { const now = currentCodeFile(pageOf(e), baseOf(state.doc).opened!); run(commands.reloadFile(now.parts, now.language, now)); }
        if (kind === "undo") run(undo);
        if (kind === "redo") run(redo);
      });
      const inView = fileFragments(state);
      applyCodeFiles(e, [{ opened: baseOf(state.doc).opened!, fragments: inView }]);
      const result = texts(e)!;
      expect(result.filter((text) => inView.some((f) => f.text === text) || !outside.includes(text))).toEqual(inView.map((f) => f.text));
      for (const text of outside) if (!inView.some((f) => f.text.includes(text))) expect(result).toContain(text);
      expect(pageOf(e).filter((b) => b.type !== "codeBlock").map((b) => b.id).slice(0, 4)).toEqual(["p0", "p1", "img", "p2"]);
      engine.destroy();
    }), { numRuns: 150, seed: 18 });
  }, 60_000);

  it("un bloque nuevo se ancla aunque otro archivo elimine su ancla", () => {
    const e = make([code("u", "u", { file: "util.js" }), code("a", "1\n2", {}, [code("v", "v", { file: "util.js" }), code("b", "3")]), para("fin")]);
    apply(e, change(file(e, "util.js"), (f) => mergeWithNext(f, 0)!), change(file(e), (f) => splitFragment(f, 0, 1)));
    expect(texts(e)).toEqual(["1", "2", "3"]);
    expect(texts(e, "util.js")).toEqual(["u\nv"]);
  });

  it("en una página real (Yjs) es un paso propio, aparte de lo escrito justo antes y después, y se guarda igual", () => {
    const doc = new Y.Doc();
    const e = mounted(withCollaboration({ collaboration: { fragment: doc.getXmlFragment("doc"), provider: { awareness: new Awareness(doc) }, user: { name: "yo", color: "#000" } } } as never));
    e.replaceBlocks(e.document, PAGE);
    e.updateBlock("p0", { content: "escrito antes" });
    const before = snapshot(e);
    applyCodeFiles(e, [change(file(e), (f) => moveFragment(splitFragment(f, 0, 1), 2, 0))]);
    const after = snapshot(e);
    expect(texts(e)).toEqual(["3", "1", "2", "4"]);
    e.updateBlock("p0", { content: "escrito después" });
    e.undo();
    expect(snapshot(e)).toBe(after);
    e.undo();
    expect(snapshot(e)).toBe(before);
    e.redo();
    expect(snapshot(e)).toBe(after);
  });
});
