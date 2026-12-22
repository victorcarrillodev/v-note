import { describe, it, expect } from "vitest";
import { Schema } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { codeExtension } from "./codeExtension";

const schema = new Schema({
  nodes: { doc: { content: "codeBlock+" }, codeBlock: { content: "text*", attrs: { language: { default: "javascript" } }, code: true, toDOM: () => ["pre", ["code", 0]] }, text: {} },
});

// jsdom no calcula geometría; ProseMirror la pide para colocar la lista.
const rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
for (const proto of [Range.prototype, Element.prototype, Text.prototype] as unknown as { getClientRects?: () => unknown; getBoundingClientRect?: () => DOMRect }[]) {
  proto.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
  proto.getBoundingClientRect = () => rect;
}

describe("Tab con sugerencias", () => {
  it("completa la sugerencia seleccionada en lugar de saltar", () => {
    const ext = codeExtension("sugerencias") as unknown as { prosemirrorPlugins?: unknown[] };
    const plugins = (ext.prosemirrorPlugins ?? (typeof ext === "function" ? (ext as never as () => { prosemirrorPlugins: unknown[] })().prosemirrorPlugins : [])) as never[];
    const host = document.createElement("div");
    document.body.appendChild(host);
    const doc = schema.node("doc", null, [schema.node("codeBlock", null, [schema.text("const total = 1;\ntot")])]);
    const view = new EditorView(host, { state: EditorState.create({ doc, plugins }) });
    const end = view.state.doc.content.size - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)).insertText("a", end)); // dispara el cambio: abre la lista
    expect(document.querySelector(".vn-code-complete")).not.toBeNull();
    const ev = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    view.dom.dispatchEvent(ev);
    expect(view.state.doc.textContent).toBe("const total = 1;\ntotal");
    expect(ev.defaultPrevented).toBe(true);
    view.destroy();
  });
});
