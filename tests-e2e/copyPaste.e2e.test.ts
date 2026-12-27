// spec 018 §2 (T-015, T-023) en Chrome real: las tres vías de copia, cortar y duplicar, con el portapapeles del navegador.
// La ida y vuelta de TODOS los tipos de bloque está en `packages/modules/src/editor/editing/ui/clipboardRoundtrip.test.tsx`.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { Page } from "./cdp";
import { ensureSpace, newPage, openFromTree, startWeb, type Web } from "./webHarness";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CTRL = 2;

/** Nodo del documento del editor (ProseMirror); se siembra así para no depender del menú «/». */
type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string };
const block = (content: Node, children: Node[] = []): Node => ({ type: "blockContainer", attrs: {}, content: [content, ...(children.length > 0 ? [{ type: "blockGroup", content: children }] : [])] });
const words = (text: string): Node[] => [{ type: "text", text }];
const para = (text: string) => block({ type: "paragraph", content: words(text) });
const cell = (text: string): Node => ({ type: "tableCell", content: [{ type: "tableParagraph", content: words(text) }] });

const TYPES: Record<string, Node> = {
  paragraph: block({ type: "paragraph", attrs: { textColor: "red" }, content: words("Texto de muestra") }),
  heading: block({ type: "heading", attrs: { level: 2 }, content: words("Encabezado de muestra") }),
  codeBlock: block({ type: "codeBlock", attrs: { language: "typescript" }, content: words("const a = 1;") }),
  callout: block({ type: "callout", attrs: { variant: "danger" }, content: words("Aviso de muestra") }),
  task: block({ type: "task", attrs: { due: "2026-12-30" }, content: words("Tarea de muestra") }),
  table: block({ type: "table", content: [{ type: "tableRow", content: [cell("Mes"), cell("Total")] }, { type: "tableRow", content: [cell("ene"), cell("3")] }] }),
  image: block({ type: "image", attrs: { url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", name: "punto.png", caption: "Pie de muestra", previewWidth: 200, wrap: "left" } }),
  equation: block({ type: "equation", attrs: { formula: "a^2 + b^2 = c^2" } }),
  mermaid: block({ type: "mermaid", attrs: { code: "graph TD;\nA-->B" } }),
  flashcard: block({ type: "flashcard", attrs: { front: "¿Qué es una pila?", back: "LIFO" } }),
  linkCard: block({ type: "linkCard", attrs: { url: "https://x.test/nota", title: "Nota de muestra", description: "Resumen" } }),
  diagram: block({ type: "diagram", attrs: { data: JSON.stringify({ shapes: [], connectors: [] }) } }),
  chart: block({ type: "chart", attrs: { data: JSON.stringify({ v: 1, type: "bar", table: { columns: ["Mes", "Ventas"], rows: [["ene", 3]] }, mapping: { x: 0, y: [1] }, style: {} }) } }),
};

const VIEW = "document.querySelector('.bn-editor').editor.view";
const TARGET = "destino";
let web: Web;
let p: Page;

/** Bloques de la página sin identificadores ni párrafos vacíos. */
const documentOf = () => p.eval<Node[]>(`(() => {
  const strip = (n) => { const { id, ...attrs } = n.attrs ?? {}; return { type: n.type, attrs, ...(n.text ? { text: n.text } : {}), ...(n.marks ? { marks: n.marks } : {}), ...(n.content ? { content: n.content.map(strip) } : {}) }; };
  return ${VIEW}.state.doc.toJSON().content[0].content.map(strip).filter((b) => !(b.content[0].type === 'paragraph' && !b.content[0].content && b.content.length === 1));
})()`);
const isTarget = (n: Node) => n.content?.[0]?.content?.[0]?.text === TARGET;

async function seed(blocks: Node[]) {
  await p.eval(`(() => { const v = ${VIEW}, s = v.state; v.dispatch(s.tr.replaceWith(0, s.doc.content.size, s.schema.nodeFromJSON({ type: 'blockGroup', content: ${JSON.stringify(blocks)} }))); })()`);
  await sleep(700); // los bloques propios se dibujan con React
}
/** Pulsa Ctrl+tecla como una persona; `commands` hace que Chrome ejecute la acción de edición que le corresponde. */
async function shortcut(key: "c" | "x" | "v", command: "copy" | "cut" | "paste") {
  const base = { key, code: `Key${key.toUpperCase()}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), modifiers: CTRL };
  await p.send("Input.dispatchKeyEvent", { type: "rawKeyDown", commands: [command], ...base });
  await p.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(300);
}
const caretAtTarget = () => p.eval(`(() => {
  const v = ${VIEW}; let at = -1; v.state.doc.descendants((n, pos) => { if (n.isText && n.text === '${TARGET}') at = pos + n.nodeSize; });
  v.focus();
  const r = document.createRange(); const d = v.domAtPos(at); r.setStart(d.node, d.offset); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r);
})()`);
/** Rectángulo visible del contenido del primer bloque. */
const firstBlock = () => p.eval<{ x: number; y: number; w: number; h: number }>("(() => { const r = document.querySelector('.bn-editor .bn-block-content').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()");

/** Vía 1: arrastrar el ratón sobre el contenido, de la primera esquina a la última. */
async function selectByDrag() {
  const r = await p.eval<{ x: number; y: number; r: number; b: number }>(`(() => {
    const c = document.querySelector('.bn-editor .bn-block-content'); const t = c.querySelector('.bn-inline-content, code'); const range = document.createRange(); range.selectNodeContents(t && t.textContent ? t : c);
    const q = (t && t.textContent ? range : c).getBoundingClientRect(); return { x: q.left, y: q.top, r: q.right, b: q.bottom };
  })()`);
  await p.drag({ x: r.x + 1, y: r.y + 6 }, { x: r.r - 1, y: r.b - 6 });
  await sleep(200);
}
/** Vía 2: pulsar el asa de 6 puntos. */
async function clickHandle() {
  const r = await firstBlock();
  await p.mouse("mouseMoved", r.x + 30, r.y + 8); await p.mouse("mouseMoved", r.x + 32, r.y + Math.min(12, r.h / 2));
  await p.waitFor("!!document.querySelector('.bn-side-menu [draggable=true]')", 8000);
  await p.click(".bn-side-menu [draggable=true]");
  await p.waitFor("!!document.querySelector('.bn-drag-handle-menu')", 8000);
  await sleep(300);
}
/** Vía 3: una opción del menú del bloque (el texto puede llevar el atajo al lado). */
async function chooseInMenu(label: string) {
  await clickHandle();
  const item = `[...document.querySelectorAll('.bn-drag-handle-menu [role=menuitem]')].find((b) => b.innerText.trim().startsWith(${JSON.stringify(label)}))`;
  expect(await p.eval<boolean>(`!!(${item})`), `el menú del bloque tiene «${label}»`).toBe(true);
  await p.eval(`(${item}).setAttribute('data-e2e-item', '')`);
  await p.click("[data-e2e-item]");
  await sleep(300);
}
/** Cierra el menú del asa, como hace la persona antes de ir a otro sitio. */
async function closeMenu() {
  if (await p.eval<boolean>("!!document.querySelector('.bn-drag-handle-menu')")) await p.key("Escape", "Escape", 27);
  await sleep(200);
}
/** Vacía el portapapeles con un testigo, para no confundir una copia muda con la anterior. */
async function resetClipboard() {
  await p.eval("(() => { const a = document.createElement('textarea'); a.id = 'e2e-clip'; a.value = 'TESTIGO'; document.body.append(a); a.focus(); a.select(); })()");
  await shortcut("c", "copy");
  await p.eval("document.getElementById('e2e-clip').remove()");
}
/** Pega en un campo suelto y devuelve lo que el navegador entregó en cada formato. */
async function readClipboard(): Promise<Record<string, string>> {
  await p.eval("(() => { const a = document.createElement('textarea'); a.id = 'e2e-clip'; document.body.append(a); a.focus(); a.addEventListener('paste', (e) => { e.preventDefault(); window.__clip = Object.fromEntries([...e.clipboardData.types].map((t) => [t, e.clipboardData.getData(t)])); }); window.__clip = {}; })()");
  await shortcut("v", "paste");
  const data = await p.eval<Record<string, string>>("window.__clip");
  await p.eval("document.getElementById('e2e-clip').remove()");
  return data;
}

beforeAll(async () => {
  web = await startWeb(4247, 9447);
  p = await web.open();
  await ensureSpace(p);
  await newPage(p, "Copias");
}, 180000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
beforeEach(async () => { await closeMenu(); await resetClipboard(); p.errors.length = 0; });

const WAYS: Record<string, () => Promise<void>> = {
  "arrastre sobre el contenido + Ctrl+C": async () => { await selectByDrag(); await shortcut("c", "copy"); },
  "asa de 6 puntos + Ctrl+C": async () => { await clickHandle(); await shortcut("c", "copy"); await closeMenu(); },
  "«Copiar» del menú del bloque": () => chooseInMenu("Copiar"),
};

describe.each(Object.entries(WAYS))("%s (RF-18, RF-19, RF-20)", (_way, copy) => {
  it.each(Object.entries(TYPES))("%s", async (_type, node) => {
    await seed([node, para(TARGET)]);
    const [original] = await documentOf();
    await copy();
    const clip = await readClipboard();
    expect(Object.keys(clip)).toEqual(expect.arrayContaining(["blocknote/html", "text/html", "text/plain"]));
    await caretAtTarget();
    await shortcut("v", "paste");
    await sleep(500);
    const after = await documentOf();
    expect(after).toHaveLength(3);
    expect(after[0]).toEqual(original);
    expect(isTarget(after[1]!)).toBe(true);
    expect(after[2]).toEqual(original);
    expect(p.errors).toEqual([]);
  }, 40000);
});

describe("cortar y duplicar usan el mismo mecanismo (RF-18)", () => {
  it.each(["paragraph", "callout", "mermaid"])("Ctrl+X con el asa: %s sale de su sitio y se pega idéntico", async (type) => {
    await seed([TYPES[type]!, para(TARGET)]);
    const [original] = await documentOf();
    await clickHandle(); await shortcut("x", "cut"); await closeMenu();
    const cut = await documentOf();
    expect(cut).toHaveLength(1);
    expect(isTarget(cut[0]!)).toBe(true);
    await caretAtTarget(); await shortcut("v", "paste"); await sleep(500);
    expect((await documentOf())[1]).toEqual(original);
  }, 40000);
  it.each(["paragraph", "callout", "mermaid"])("«Duplicar» del menú: %s queda repetido debajo", async (type) => {
    await seed([TYPES[type]!, para(TARGET)]);
    const [original] = await documentOf();
    await chooseInMenu("Duplicar");
    const after = await documentOf();
    expect(after).toHaveLength(3);
    expect(after.slice(0, 2)).toEqual([original, original]);
  }, 40000);
});

describe("bloques de código (RF-20, RF-28)", () => {
  it.each(["asa de 6 puntos + Ctrl+C", "«Copiar» del menú del bloque"])("%s y pegar enseguida: se repite debajo, no dentro", async (way) => {
    await seed([TYPES.codeBlock!, para(TARGET)]);
    const [original] = await documentOf();
    await WAYS[way]!(); await shortcut("v", "paste"); await sleep(500);
    const after = await documentOf();
    expect(after).toHaveLength(3);
    expect(after.slice(0, 2)).toEqual([original, original]);
  }, 40000);
  it("una selección que empieza en el código y acaba en otro bloque se reemplaza por lo pegado", async () => {
    await seed([TYPES.callout!, TYPES.codeBlock!, para("medio"), para(TARGET)]);
    const [original] = await documentOf();
    await WAYS["asa de 6 puntos + Ctrl+C"]!();
    const at = (type: string, side: "left" | "right") => p.eval<{ x: number; y: number }>(`(() => { const e = [...document.querySelectorAll('.bn-editor [data-content-type=${type}] .bn-inline-content, .bn-editor [data-content-type=${type}] code')][0]; const r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(); return { x: q.${side}, y: q.top + q.height / 2 }; })()`);
    await p.drag(await at("codeBlock", "left"), await at("paragraph", "right")); await sleep(200);
    expect(await p.eval<string[]>(`(() => { const s = ${VIEW}.state.selection; return [s.$from.parent.type.name, s.$to.parent.type.name]; })()`)).toEqual(["codeBlock", "paragraph"]);
    await shortcut("v", "paste"); await sleep(500);
    const after = await documentOf();
    expect(after).toHaveLength(3);
    expect(after.slice(0, 2)).toEqual([original, original]);
    expect(isTarget(after[2]!)).toBe(true);
  }, 40000);
});

describe("varios bloques, otra página y aviso", () => {
  it("arrastrar sobre varios bloques los copia todos, en orden y con sus hijos (RF-25)", async () => {
    const parent = block({ type: "toggleListItem", content: words("Plegable") }, [TYPES.callout!]);
    await seed([TYPES.heading!, TYPES.equation!, parent, para("Último"), para(TARGET)]);
    await p.eval("document.querySelector('.bn-toggle-button')?.click()"); await sleep(300); // abre el plegable
    const originals = (await documentOf()).slice(0, 4);
    const at = (text: string, side: "left" | "right") => p.eval<{ x: number; y: number }>(`(() => { const e = [...document.querySelectorAll('.bn-editor .bn-inline-content')].find((n) => n.textContent === ${JSON.stringify(text)}); const r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(); return { x: q.${side}, y: q.top + q.height / 2 }; })()`);
    await p.drag(await at("Encabezado de muestra", "left"), await at("Último", "right"));
    await shortcut("c", "copy");
    await caretAtTarget(); await shortcut("v", "paste"); await sleep(500);
    const after = await documentOf();
    expect(isTarget(after[4]!)).toBe(true);
    expect(after.slice(5)).toEqual(originals);
  }, 40000);
  it("se pega en otra página del espacio (RF-20)", async () => {
    await seed([TYPES.mermaid!, para(TARGET)]);
    const [original] = await documentOf();
    await WAYS["asa de 6 puntos + Ctrl+C"]!();
    await newPage(p, "Otra");
    await p.eval("document.querySelector('.bn-editor').focus()");
    await shortcut("v", "paste"); await sleep(700);
    const pasted = await documentOf();
    await openFromTree(p, "Copias");
    expect(pasted).toEqual([original]);
  }, 60000);
  it("lo que otra web escriba en el formato interno se valida aunque no traiga bloques ni text/html (RF-21)", async () => {
    await seed([para(TARGET)]);
    await p.eval(`(() => { const a = document.createElement('textarea'); a.id = 'e2e-evil'; a.value = 'x'; document.body.append(a); a.focus(); a.select(); a.addEventListener('copy', (e) => { e.preventDefault(); e.clipboardData.setData('blocknote/html', '<embed src="javascript:void 0">'); e.clipboardData.setData('text/plain', 'x'); }); })()`);
    await shortcut("c", "copy");
    await p.eval("document.getElementById('e2e-evil').remove()");
    expect(Object.keys(await readClipboard()).sort()).toEqual(["blocknote/html", "text/plain"]);
    await caretAtTarget(); await shortcut("v", "paste"); await sleep(500);
    expect(JSON.stringify(await documentOf())).not.toContain("javascript:");
  }, 40000);
  it("copiar desde el menú avisa «Copiado» (RF-28)", async () => {
    await seed([TYPES.callout!, para(TARGET)]);
    await chooseInMenu("Copiar");
    await p.waitFor("[...document.querySelectorAll('[role=status]')].some((n) => n.textContent.includes('Copiado'))", 3000);
  }, 40000);
  it("si el navegador niega la copia, avisa en lugar de callar (RF-23)", async () => {
    await seed([TYPES.callout!, para(TARGET)]);
    // Toda escritura al portapapeles falla, sea cual sea la API que use la app.
    await p.eval("(() => { window.__exec = document.execCommand; document.execCommand = () => false; window.__block = (e) => { e.stopImmediatePropagation(); }; for (const t of ['copy', 'cut']) window.addEventListener(t, window.__block, true); for (const m of ['write', 'writeText']) navigator.clipboard[m] = () => Promise.reject(new DOMException('no', 'NotAllowedError')); })()");
    try {
      await chooseInMenu("Copiar");
      await p.waitFor("[...document.querySelectorAll('[role=status], [role=alert]')].some((n) => /copi|portapapeles/i.test(n.textContent) && !n.textContent.includes('Copiado'))", 3000);
    } finally {
      await p.eval("(() => { document.execCommand = window.__exec; for (const t of ['copy', 'cut']) window.removeEventListener(t, window.__block, true); for (const m of ['write', 'writeText']) delete navigator.clipboard[m]; })()");
    }
  }, 40000);
});
