// T-13 (S10,S8) + Spec 016 Fase 1: subrayados, clic libre, Ctrl+., autocorrección segura y Retroceso que aprende.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Schema } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { classForSpellKind, spellPlugin, collectErrors, refreshSpell, showSpellError, type SpellHit } from "./spellPlugin";
import type { Misspelling } from "../application/checkText";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*", attrs: { id: { default: null } }, toDOM: () => ["p", 0] },
    heading: { group: "block", content: "inline*", toDOM: () => ["h2", 0] },
    codeBlock: { group: "block", content: "text*", attrs: { language: { default: "text" } }, code: true, toDOM: () => ["pre", ["code", 0]] },
    text: { group: "inline" },
  },
  marks: {
    code: { toDOM: () => ["code", 0], parseDOM: [{ tag: "code" }] },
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
afterEach(() => { view?.destroy(); host.remove(); vi.useRealTimers(); });

describe("classForSpellKind", () => {
  it("asigna rojo a ortografía/pegadas, azul a gramática/puntuación/mayúsculas/espacios/repetidas y gris a dudas", () => {
    expect(classForSpellKind("spelling")).toBe("vn-misspelled");
    expect(classForSpellKind("joined")).toBe("vn-misspelled");
    expect(classForSpellKind("english")).toBe("vn-misspelled");
    expect(classForSpellKind("grammar")).toBe("vn-spell-question");
    expect(classForSpellKind("question")).toBe("vn-spell-question");
    expect(classForSpellKind("spacing")).toBe("vn-spell-question");
    expect(classForSpellKind("capital")).toBe("vn-spell-question");
    expect(classForSpellKind("repeated")).toBe("vn-spell-question");
    expect(classForSpellKind("doubt")).toBe("vn-spell-doubt");
  });
});

describe("showSpellError", () => {
  it("si la columna se está estrechando, sigue al error en cada cambio de tamaño y deja de hacerlo al terminar (spec 018 RF-112)", async () => {
    let resized = () => {}, finish = () => {};
    const disconnect = vi.fn(), scroll = vi.fn();
    vi.stubGlobal("ResizeObserver", class { constructor(cb: () => void) { resized = cb; } observe() {} disconnect = disconnect; });
    const native = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scroll;
    try {
      host.innerHTML = `<main id="contenido"></main>`;
      const main = host.firstElementChild as HTMLElement;
      view = new EditorView(main, { state: EditorState.create({ schema, doc: doc(["paragraph", "hola zzcasa"]), plugins: [spellPlugin({ check, onMisspelledMenu: () => {} })] }) });
      showSpellError(view, { from: 6, to: 12 });
      expect(scroll).toHaveBeenCalledTimes(1); // columna quieta: una vez y ya
      host.getAnimations = () => [{ finished: new Promise<void>((r) => { finish = r; }) } as unknown as Animation];
      showSpellError(view, { from: 6, to: 12 });
      resized();
      expect(scroll).toHaveBeenCalledTimes(3);
      expect(disconnect).not.toHaveBeenCalled();
      finish(); await flush();
      expect(disconnect).toHaveBeenCalledOnce();
      expect(scroll).toHaveBeenCalledTimes(4);
    } finally { Element.prototype.scrollIntoView = native; vi.unstubAllGlobals(); }
  });
});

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
  it("clic izquierdo sobre un error NO abre el menú (solo mueve el cursor)", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    view.posAtCoords = () => ({ pos: 8, inside: -1 });
    host.querySelector(".vn-misspelled")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 50, clientY: 110 }));
    expect(hits).toEqual([]);
  });
  it("Ctrl+. con el cursor sobre un error abre el menú encima de la palabra", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    view.coordsAtPos = () => ({ left: 40, right: 90, top: 100, bottom: 118 });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 8)));
    const ev = new KeyboardEvent("keydown", { key: ".", ctrlKey: true, cancelable: true });
    const handled = view.someProp("handleKeyDown", (f) => f(view, ev));
    expect(handled).toBe(true);
    expect(ev.defaultPrevented).toBe(true);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ text: "zzcasa", x: 40, y: 100, above: true });
  });
  it("Ctrl+. fuera de un error no abre nada", async () => {
    mount(doc(["paragraph", "hola zzcasa"]));
    await flush();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    const ev = new KeyboardEvent("keydown", { key: ".", ctrlKey: true, cancelable: true });
    expect(view.someProp("handleKeyDown", (f) => f(view, ev))).toBeFalsy();
    expect(hits).toEqual([]);
  });
  it("no subraya la palabra que se está escribiendo hasta terminarla con espacio", async () => {
    mount(doc(["paragraph", "hola zzc"]));
    await flush();
    expect(underlined()).toEqual(["zzc"]);
    const end = view.state.doc.content.size - 1;
    const tr1 = view.state.tr.insertText("a", end);
    tr1.setSelection(TextSelection.create(tr1.doc, end + 1));
    view.dispatch(tr1);
    await flush();
    expect(underlined()).toEqual([]);
    const newEnd = view.state.doc.content.size - 1;
    const tr2 = view.state.tr.insertText(" ", newEnd);
    tr2.setSelection(TextSelection.create(tr2.doc, newEnd + 1));
    view.dispatch(tr2);
    await flush();
    expect(underlined()).toEqual(["zzca"]);
  });
  it("retiene decoraciones gramaticales ~800 ms en el bloque editado sin cerrar oración (modo producción)", async () => {
    hits = [];
    const mixedCheck = async (text: string): Promise<Misspelling[]> => {
      const out: Misspelling[] = [];
      const sp = /zzcasa/.exec(text);
      if (sp) out.push({ text: sp[0], start: sp.index, end: sp.index + sp[0].length, kind: "spelling", isError: true });
      const gr = /la problema/.exec(text);
      if (gr) out.push({ text: gr[0], start: gr.index, end: gr.index + gr[0].length, kind: "grammar", isError: true });
      return out;
    };
    const plugin = spellPlugin({ check: mixedCheck, onMisspelledMenu: (h) => hits.push(h) });
    view = new EditorView(host, { state: EditorState.create({ schema, doc: doc(["paragraph", "zzcasa la problema"]), plugins: [plugin] }) });
    await vi.advanceTimersByTimeAsync(250);
    expect(host.querySelectorAll(".vn-misspelled")).toHaveLength(1);
    expect(host.querySelectorAll(".vn-spell-question")).toHaveLength(1);

    const end = view.state.doc.content.size - 1;
    const tr = view.state.tr.insertText("x", end);
    tr.setSelection(TextSelection.create(tr.doc, end + 1));
    view.dispatch(tr);
    await vi.advanceTimersByTimeAsync(250);
    expect(host.querySelectorAll(".vn-misspelled")).toHaveLength(1);
    expect(host.querySelectorAll(".vn-spell-question")).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(600);
    expect(host.querySelectorAll(".vn-spell-question")).toHaveLength(1);
  });
});

describe("autocorrección al escribir", () => {
  const type = (text: string) => {
    const pos = view.state.doc.content.size - 1;
    return view.someProp("handleTextInput", (f) => f(view, pos, pos, text, () => view.state.tr));
  };
  const backspace = () => {
    const ev = new KeyboardEvent("keydown", { key: "Backspace", cancelable: true });
    return view.someProp("handleKeyDown", (f) => f(view, ev));
  };
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); });
  afterEach(() => { view?.destroy(); host.remove(); });
  it("corrige la palabra anterior al escribir un separador, si está activada", () => {
    mount(doc(["paragraph", "Hola tambien"]), { autoCorrect: () => true });
    expect(type(" ")).toBe(true);
    expect(view.state.doc.textContent).toBe("Hola también ");
  });
  it("Retroceso inmediato revierte la autocorrección y avisa para aprender", () => {
    const reverts: string[] = [];
    const suppressed = new Set<string>();
    const onAutoCorrectRevert = (w: string) => {
      reverts.push(w);
      if (reverts.filter((x) => x === w).length >= 2) suppressed.add(w);
    };
    mount(doc(["paragraph", "Hola tambien"]), {
      autoCorrect: () => true,
      isAutoCorrectSuppressed: (w) => suppressed.has(w),
      onAutoCorrectRevert,
    });
    expect(type(" ")).toBe(true);
    expect(view.state.doc.textContent).toBe("Hola también ");
    expect(view.state.selection.from).toBe(14);
    expect(backspace()).toBe(true);
    expect(view.state.doc.textContent).toBe("Hola tambien ");
    expect(reverts).toEqual(["tambien"]);

    view.destroy();
    mount(doc(["paragraph", "Otra tambien"]), {
      autoCorrect: () => true,
      isAutoCorrectSuppressed: (w) => suppressed.has(w),
      onAutoCorrectRevert,
    });
    expect(type(" ")).toBe(true);
    expect(backspace()).toBe(true);
    expect(reverts).toEqual(["tambien", "tambien"]);

    view.destroy();
    mount(doc(["paragraph", "Mas tambien"]), {
      autoCorrect: () => true,
      isAutoCorrectSuppressed: (w) => suppressed.has(w),
      onAutoCorrectRevert,
    });
    expect(type(" ")).toBeFalsy();
  });
  it("capitaliza inicio de párrafo y tras punto, pero no en títulos ni tras etc.", () => {
    mount(doc(["paragraph", "hola"]), { autoCorrect: () => true });
    expect(type(" ")).toBe(true);
    expect(view.state.doc.textContent).toBe("Hola ");

    view.destroy();
    mount(doc(["paragraph", "Uno. dos"]), { autoCorrect: () => true });
    expect(type(" ")).toBe(true);
    expect(view.state.doc.textContent).toBe("Uno. Dos ");

    view.destroy();
    mount(doc(["heading", "titulo"]), { autoCorrect: () => true });
    expect(type(" ")).toBeFalsy();

    view.destroy();
    mount(doc(["paragraph", "Gatos, etc. perros"]), { autoCorrect: () => true });
    expect(type(" ")).toBeFalsy();
  });
  it("autocorrige inglés seguro y respeta código en bloque y en línea", () => {
    mount(doc(["paragraph", "This is teh"]), { autoCorrect: () => true, primaryLang: () => "en-US" });
    expect(type(" ")).toBe(true);
    expect(view.state.doc.textContent).toBe("This is the ");

    view.destroy();
    mount(doc(["paragraph", "tambien"]), { autoCorrect: () => false });
    expect(type(" ")).toBeFalsy();

    view.destroy();
    mount(doc(["codeBlock", "tambien"]), { autoCorrect: () => true });
    expect(type(" ")).toBeFalsy();

    view.destroy();
    const inlineCodeDoc = schema.node("doc", null, [
      schema.node("paragraph", null, [schema.text("tambien", [schema.marks.code!.create()])]),
    ]);
    mount(inlineCodeDoc, { autoCorrect: () => true });
    expect(type(" ")).toBeFalsy();
  });
});

describe("blockMode por bloque", () => {
  const pWithId = (id: string, text: string) => schema.node("paragraph", { id }, text ? [schema.text(text)] : []);
  const typeText = (ch: string) => {
    let handled = false;
    const { from, to } = view.state.selection;
    view.someProp("handleTextInput", (f) => (handled = Boolean(f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)))));
    return handled;
  };

  it("«off» oculta subrayados y desactiva la autocorrección solo en ese bloque", async () => {
    const d = schema.node("doc", null, [
      pWithId("b-off", "zzuno tambien"),
      pWithId("b-on", "zzdos tambien"),
    ]);
    mount(d, {
      autoCorrect: () => true,
      blockMode: (id) => (id === "b-off" ? "off" : undefined),
    });
    await flush();
    expect(underlined()).toEqual(["zzdos"]);
    expect(collectErrors(view.state).map((e) => e.text)).toEqual(["zzdos"]);

    const endFirst = view.state.doc.child(0).nodeSize - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, endFirst)));
    expect(typeText(" ")).toBeFalsy();

    const endSecond = view.state.doc.content.size - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, endSecond)));
    expect(typeText(" ")).toBe(true);
    expect(view.state.doc.child(1).textContent).toBe("zzdos también ");
  });

  it("«es» y «en» reenvían forceLang al check y «en» habilita autocorrección inglesa en ese bloque", async () => {
    const calls: Array<{ text: string; opts?: { allowBlockStart?: boolean; forceLang?: "es" | "en" } }> = [];
    const d = schema.node("doc", null, [
      pWithId("b-es", "hola"),
      pWithId("b-en", "hello i"),
    ]);
    mount(d, {
      autoCorrect: () => true,
      primaryLang: () => "es-MX",
      blockMode: (id) => (id === "b-es" ? "es" : id === "b-en" ? "en" : undefined),
      check: async (text, opts) => {
        calls.push({ text, ...(opts ? { opts } : {}) });
        return [];
      },
    });
    await flush();
    expect(calls).toContainEqual({ text: "hola", opts: { allowBlockStart: true, forceLang: "es" } });
    expect(calls).toContainEqual({ text: "hello i", opts: { allowBlockStart: true, forceLang: "en" } });

    const endEn = view.state.doc.content.size - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, endEn)));
    expect(typeText(" ")).toBe(true);
    expect(view.state.doc.child(1).textContent).toBe("hello I ");
  });
});
