// T-13 (S10,S8): el plugin subraya errores en bloques de texto y, en código, solo comentarios/strings.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Schema } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { spellPlugin, collectErrors, refreshSpell, type SpellHit } from "./spellPlugin";
import type { Misspelling } from "../application/checkText";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*", toDOM: () => ["p", 0] },
    heading: { group: "block", content: "inline*", toDOM: () => ["h2", 0] },
    codeBlock: { group: "block", content: "text*", attrs: { language: { default: "text" } }, code: true, toDOM: () => ["pre", ["code", 0]] },
    text: { group: "inline" },
  },
});
const doc = (...blocks: Array<[string, string, string?]>) => schema.node("doc", null, blocks.map(([type, text, lang]) =>
  schema.node(type, lang ? { language: lang } : null, text ? [schema.text(text)] : [])));

// Motor falso: marca como error cualquier palabra que empiece por «zz».
const check = async (text: string): Promise<Misspelling[]> =>
  [...text.matchAll(/zz\w*/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length }));

let host: HTMLElement, view: EditorView, hits: SpellHit[];
function mount(d: ReturnType<typeof doc>, extra: Partial<Parameters<typeof spellPlugin>[0]> = {}) {
  hits = [];
  const plugin = spellPlugin({ check, debounceMs: 10, onMisspelledMenu: (h) => hits.push(h), ...extra });
  view = new EditorView(host, { state: EditorState.create({ schema, doc: d, plugins: [plugin] }) });
  return plugin;
}
const flush = () => vi.advanceTimersByTimeAsync(20);
const underlined = () => [...host.querySelectorAll(".vn-misspelled")].map((e) => e.textContent);

beforeEach(() => { vi.useFakeTimers(); host = document.createElement("div"); document.body.append(host); });
afterEach(() => { view.destroy(); host.remove(); vi.useRealTimers(); });

describe("spellPlugin", () => {
  it("subraya errores en párrafos y títulos tras el debounce", async () => {
    mount(doc(["paragraph", "hola zzcasa mundo"], ["heading", "zzTitulo ok"]));
    expect(underlined()).toEqual([]);
    await flush();
    expect(underlined()).toEqual(["zzcasa", "zzTitulo"]);
  });
  it("al editar, solo se revisa el texto cambiado", async () => {
    const seen: string[] = [];
    mount(doc(["paragraph", "uno zza"], ["paragraph", "dos"]), { check: async (t) => { seen.push(t); return check(t); } });
    await flush(); seen.length = 0;
    view.dispatch(view.state.tr.insertText(" zzb", view.state.doc.content.size - 1)); // fin del segundo párrafo
    await flush();
    expect(seen).toEqual(["dos zzb"]);
    expect(underlined()).toEqual(["zza", "zzb"]);
  });
  it("en bloques de código usa el enmascarado inyectado (solo comentarios/strings)", async () => {
    const code = "zzvar = 1 // zznota";
    mount(doc(["codeBlock", code, "js"]), { maskCode: (text) => text.replace(/^.*\/\/ /, (m) => " ".repeat(m.length)) });
    await flush();
    expect(underlined()).toEqual(["zznota"]);
  });
  it("sin maskCode los bloques de código no se revisan", async () => {
    mount(doc(["codeBlock", "zzvar", "js"]));
    await flush();
    expect(underlined()).toEqual([]);
  });
  it("collectErrors lista todos los errores con su posición en el documento", async () => {
    mount(doc(["paragraph", "a zzx"], ["paragraph", "zzy b"]));
    await flush();
    const errs = collectErrors(view.state);
    expect(errs.map((e) => e.text)).toEqual(["zzx", "zzy"]);
    for (const e of errs) expect(view.state.doc.textBetween(e.from, e.to)).toBe(e.text);
  });
  it("refreshSpell vuelve a revisar todo (cambio de idioma o de diccionario personal)", async () => {
    let words = ["zza"];
    mount(doc(["paragraph", "zza zzb"]), { check: async (t) => (await check(t)).filter((m) => words.includes(m.text)) });
    await flush();
    expect(underlined()).toEqual(["zza"]);
    words = ["zzb"];
    refreshSpell(view);
    await flush();
    expect(underlined()).toEqual(["zzb"]);
  });
  it("clic derecho sobre un error avisa con la palabra y su rango", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    const span = host.querySelector(".vn-misspelled") as HTMLElement;
    const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 6 });
    view.posAtCoords = () => ({ pos: 8, inside: -1 }); // jsdom no calcula geometría
    span.dispatchEvent(ev);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ text: "zzcasa", x: 5, y: 6 });
    expect(ev.defaultPrevented).toBe(true);
  });
  it("clic derecho fuera de un error no hace nada", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    view.posAtCoords = () => ({ pos: 2, inside: -1 });
    const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    host.querySelector("p")!.dispatchEvent(ev);
    expect(hits).toEqual([]);
    expect(ev.defaultPrevented).toBe(false);
  });
  it("clic normal sobre un error abre las sugerencias encima de la palabra", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    view.posAtCoords = () => ({ pos: 8, inside: -1 });
    view.coordsAtPos = () => ({ left: 40, right: 90, top: 100, bottom: 118 });
    host.querySelector(".vn-misspelled")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 50, clientY: 110 }));
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ text: "zzcasa", x: 40, y: 100, above: true });
  });
  it("clic normal fuera de un error o con texto seleccionado no abre nada", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    view.posAtCoords = () => ({ pos: 2, inside: -1 });
    host.querySelector("p")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(hits).toEqual([]);
  });
});

describe("autocorrección al escribir", () => {
  const type = (text: string) => {
    const pos = view.state.doc.content.size - 1;
    return view.someProp("handleTextInput", (f) => f(view, pos, pos, text, () => view.state.tr));
  };
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); });
  afterEach(() => { view?.destroy(); host.remove(); });
  it("corrige la palabra anterior al escribir un separador, si está activada", () => {
    mount(doc(["paragraph", "Hola tambien"]), { autoCorrect: () => true });
    expect(type(" ")).toBe(true);
    expect(view.state.doc.textContent).toBe("Hola también ");
  });
  it("apagada o en código no hace nada", () => {
    mount(doc(["paragraph", "tambien"]), { autoCorrect: () => false });
    expect(type(" ")).toBeFalsy();
    view.destroy();
    mount(doc(["codeBlock", "tambien"]), { autoCorrect: () => true });
    expect(type(" ")).toBeFalsy();
  });
});
