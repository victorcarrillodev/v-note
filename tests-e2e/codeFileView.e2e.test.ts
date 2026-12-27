// 018 §4 T-048 (e2e real en Chrome): vista de archivo completo (RF-45 a RF-60) y los tres modos de ejecución desde la página (RF-38).
// Los controles se buscan por rol y nombre en el árbol de accesibilidad del navegador, como los oye un lector de pantalla; ratón y teclado son reales.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import { startWeb, ensureSpace, newPage, openFromTree, type Web } from "./webHarness";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let web: Web;
let p: Awaited<ReturnType<Web["open"]>>;
beforeAll(async () => { web = await startWeb(4311, 9511); p = await web.open(); await ensureSpace(p); }, 240_000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
beforeEach(async () => {
  // Una prueba que falla puede dejar la vista o un menú abiertos: taparían la página de la siguiente.
  if (await p.eval<boolean>("!!document.querySelector('[role=dialog], [role=alertdialog], [role=menu]')")) { await p.reload(); await ensureSpace(p); }
  p.errors.length = 0;
});
afterEach(() => { expect(p.errors).toEqual([]); });

// ───────────────────────── Búsqueda por rol y nombre
type Name = string | RegExp;
type Found = { id: number; name: string };
/** Elementos visibles para el lector de pantalla con ese rol y nombre (lo que queda bajo un diálogo modal no cuenta). */
async function find(role: string, name: Name = /^/, inside?: Found): Promise<Found[]> {
  const from = inside ? { backendNodeId: inside.id } : { objectId: (await p.send("Runtime.evaluate", { expression: "document" })).result.objectId };
  const { nodes } = await p.send("Accessibility.queryAXTree", { ...from, role });
  return (nodes as { ignored: boolean; backendDOMNodeId: number; name?: { value: string } }[])
    .filter((n) => !n.ignored).map((n) => ({ id: n.backendDOMNodeId, name: (n.name?.value ?? "").replace(/\s+/g, " ").trim() }))
    .filter((n) => (typeof name === "string" ? n.name === name : name.test(n.name)));
}
const count = async (role: string, name?: Name) => (await find(role, name)).length;
async function until<T>(read: () => Promise<T | undefined | false>, what: string, timeout = 5000): Promise<T> {
  for (const t0 = Date.now(); ;) {
    const value = await read();
    if (value) return value;
    if (Date.now() - t0 > timeout) throw new Error(`No aparece: ${what}`);
    await sleep(100);
  }
}
const get = (role: string, name: Name = /^/, nth = 0, timeout?: number) => until(async () => (await find(role, name))[nth], `${role} ${String(name)}`, timeout);
const gone = (role: string, name?: Name) => until(async () => (await count(role, name)) === 0, `el cierre de ${role} ${String(name ?? "")}`);
/** Ejecuta `fn` en la página con el elemento como `this`. */
async function on<T>(el: Found, fn: string, ...args: unknown[]): Promise<T> {
  const { object } = await p.send("DOM.resolveNode", { backendNodeId: el.id });
  const r = await p.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: fn, arguments: args.map((value) => ({ value })), returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value as T;
}
const focused = (el: Found) => on<boolean>(el, "function () { return this.contains(document.activeElement); }");

// ───────────────────────── Ratón y teclado
type Point = { x: number; y: number };
async function clickAt({ x, y }: Point, times = 1) {
  await p.mouse("mouseMoved", x, y);
  for (let clickCount = 1; clickCount <= times; clickCount++) for (const type of ["mousePressed", "mouseReleased"]) await p.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount });
  await sleep(300);
}
/** Centro del elemento; exige que ese punto sea suyo (nada lo tapa). */
async function centerOf(el: Found): Promise<Point> {
  await on(el, "function () { this.scrollIntoView({ block: 'nearest' }); }");
  await sleep(150);
  const at = await on<Point & { free: boolean }>(el, "function () { const r = this.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, free: this.contains(top) || !!top?.closest('label')?.contains(this) }; }");
  expect(at.free, `otro elemento tapa «${el.name}»`).toBe(true);
  return at;
}
const press = async (role: string, name: Name, nth = 0) => clickAt(await centerOf(await get(role, name, nth)));
/** Clic sobre un texto visible exacto. */
async function clickText(text: string, times = 1) {
  const expr = `[...document.querySelectorAll('body *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3) && e.textContent.trim() === ${JSON.stringify(text)} && e.getBoundingClientRect().width > 1)[0]`;
  await p.waitFor(expr, 5000);
  await p.eval(`${expr}.scrollIntoView({ block: 'nearest' })`);
  await sleep(150);
  await clickAt(await p.eval<Point>(`(() => { const r = document.createRange(); r.selectNodeContents(${expr}); const b = r.getBoundingClientRect(); return { x: b.x + Math.min(b.width / 2, 40), y: b.y + b.height / 2 }; })()`), times);
}
const ALT = 1, CTRL = 2, SHIFT = 8;
const VK: Record<string, number> = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, Delete: 46, ArrowUp: 38, ArrowDown: 40, Home: 36, End: 35, F2: 113, F6: 117, "/": 191 };
/** Pulsa una tecla; las letras van sin `text`, así que no escriben. */
async function key(name: string, modifiers = 0) {
  const letter = /^[a-z]$/.test(name);
  await p.key(letter && modifiers & SHIFT ? name.toUpperCase() : name, letter ? `Key${name.toUpperCase()}` : name === "/" ? "Slash" : name, letter ? name.toUpperCase().charCodeAt(0) : VK[name]!, modifiers);
  await sleep(200);
}
const type = async (text: string) => { await p.typeText(text); await sleep(200); };

// ───────────────────────── La página
type Code = { text: string; file: string; language: string; hidden: boolean };
type Block = string | Code;
const py = (text: string, more: Partial<Code> = {}): Code => ({ text, file: "main.py", language: "python", hidden: false, ...more });
const js = (text: string, more: Partial<Code> = {}): Code => ({ text, file: "app.js", language: "javascript", hidden: false, ...more });

/** Bloques de la página en orden, leídos del documento (un fragmento oculto también cuenta). Los párrafos vacíos que añade el editor no interesan. */
const blocks = () => p.eval<Block[]>(`(() => { const out = []; document.querySelector('.bn-editor').editor.state.doc.descendants((n) => {
  if (n.type.name === 'codeBlock') out.push({ text: n.textContent, file: n.attrs.file, language: n.attrs.language, hidden: n.attrs.hidden });
  else if (n.type.name === 'paragraph' && n.textContent) out.push(n.textContent);
}); return out; })()`);
/** Página nueva con esos bloques. Se escriben en el documento, fuera del historial: Ctrl+Z en la página solo deshace lo que hace la prueba. */
async function codePage(title: string, list: Block[]) {
  await newPage(p, title);
  await p.eval(`(() => { const { view } = document.querySelector('.bn-editor').editor, { schema, doc, tr } = view.state;
    const block = (b) => { const { text, ...attrs } = typeof b === 'string' ? { text: b } : b;
      return { type: 'blockContainer', attrs: { id: crypto.randomUUID() }, content: [{ type: typeof b === 'string' ? 'paragraph' : 'codeBlock', attrs, content: text ? [{ type: 'text', text }] : [] }] }; };
    view.dispatch(tr.replaceWith(0, doc.content.size, schema.nodeFromJSON({ type: 'blockGroup', content: ${JSON.stringify(list)}.map(block) })).setMeta('addToHistory', false)); })()`);
  await sleep(500);
  expect(await blocks(), "andamiaje: la página no quedó con los bloques pedidos").toEqual(list);
}
/** Cambio llegado de fuera (otra ventana, sincronización): el documento de la página cambia sin pasar por la vista. */
async function changeOutside(from: string, to: string) {
  await p.eval(`(() => { const { view } = document.querySelector('.bn-editor').editor; let at; view.state.doc.descendants((n, pos) => { if (n.type.name === 'codeBlock' && n.textContent === ${JSON.stringify(from)}) at = pos + 1; });
    view.dispatch(view.state.tr.insertText(${JSON.stringify(to)}, at, at + ${from.length}).setMeta('addToHistory', false)); })()`);
  await sleep(500);
}
/** Ctrl+Z (o lo que se pida) con el cursor en el último párrafo de la página. */
const onPage = async (name: string, modifiers = CTRL) => { await clickText("final"); await key(name, modifiers); await sleep(300); };
const LOCK = async () => {
  await press("button", "Opciones de la página");
  await sleep(700);
  await p.eval("[...document.querySelectorAll('label')].find((l) => l.textContent.trim() === 'Bloquear página').click()");
  await p.waitFor("document.querySelector('.bn-editor').getAttribute('contenteditable') === 'false'", 5000);
  await p.click('[aria-label="Título de la página"]'); // un clic fuera cierra el panel
  await sleep(1000);
};

// ───────────────────────── La vista
const OPEN = "Abrir archivo completo", CLOSE = "Cerrar y aplicar los cambios", VIEW = /^Archivo completo: /;
const EDITOR = /^Código de /, STATUS = "Estado del editor", OUTPUT = "Salida", TAB_FIELD = "Nombre del archivo";
const editor = () => get("textbox", EDITOR);
const inEditor = async () => focused(await editor());
/** Abre la vista desde el bloque de código `n` de la página. */
async function open(n = 0) { await press("button", OPEN, n); await get("dialog", VIEW); await sleep(400); }
const close = async () => { await press("button", CLOSE); await gone("dialog", VIEW); await sleep(300); };
/** Texto de cada fragmento en la vista, sin botones, números ni separadores. */
const fragments = async () => on<string[]>(await editor(), "function () { return [...this.querySelectorAll('pre')].map((e) => { const c = e.cloneNode(true); c.querySelectorAll('button, [role=group], [aria-hidden=true]').forEach((x) => x.remove()); return c.textContent; }); }");
const statusText = async () => (await on<string>(await get("group", STATUS), "function () { return this.innerText; }")).replace(/\s+/g, " ");
const separators = () => count("group", /^Fragmento \d+ de \d+$/);
/** Clic justo después de `needle` en el código: ahí queda el cursor. */
async function caretAfter(needle: string) {
  const at = await on<Point | null>(await editor(), `function (needle) {
    for (const pre of this.querySelectorAll('pre')) {
      const walk = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT, (t) => (t.parentElement.closest('button, [role=group], [aria-hidden=true]') ? 2 : 1));
      const nodes = []; let text = ''; for (let t; (t = walk.nextNode());) { nodes.push([t, text.length]); text += t.data; }
      const found = text.indexOf(needle); if (found < 0) continue;
      const last = found + needle.length - 1, [node, start] = nodes.findLast(([, s]) => s <= last), r = document.createRange();
      r.setStart(node, last - start); r.setEnd(node, last - start + 1);
      const b = r.getBoundingClientRect(); return { x: b.right - 1, y: b.y + b.height / 2 };
    }
    return null; }`, needle);
  if (!at) throw new Error(`«${needle}» no está en el código de la vista`);
  await clickAt(at);
}
/** Mensaje en una región viva (`status` o `alert`). */
const announced = (text: string) => p.waitFor(`[...document.querySelectorAll('[role=status], [role=alert]')].some((e) => e.textContent.includes(${JSON.stringify(text)}))`, 5000);
const fragmentAction = async (n: number, action: string) => { await press("button", `Acciones del fragmento ${n}`); await press("menuitem", new RegExp(`^${action}`)); };
/** Números de línea como se ven: salen del dibujo del navegador, también si los escribe un contador de CSS. */
async function lineNumbers(): Promise<number[]> {
  const { documents: [doc], strings } = await p.send("DOMSnapshot.captureSnapshot", { computedStyles: [] });
  const { nodes, layout } = doc;
  const hasRole = (i: number, role: string) => (nodes.attributes[i] as number[]).some((a, k, all) => k % 2 === 0 && strings[a] === "role" && strings[all[k + 1]!] === role);
  const within = (i: number, role: string): boolean => i >= 0 && (hasRole(i, role) || within(nodes.parentIndex[i], role));
  const inside = (i: number) => within(i, "textbox") && within(i, "dialog"); // el editor de la página, detrás, también es un `textbox`
  return (layout.nodeIndex as number[]).flatMap((node, k) => { const text = strings[layout.text[k]] ?? ""; return /^\s*\d+\s*$/.test(text) && inside(node) ? [Number(text)] : []; });
}
/** Ejecuta el archivo en la vista y devuelve lo que muestra la salida. */
async function runInView() {
  await press("button", "Ejecutar");
  const region = await until(async () => { const r = (await find("region", OUTPUT))[0]; return r && (await on<string>(r, "function () { return this.innerText; }")).trim() ? r : undefined; }, "la salida de la ejecución", 180_000);
  return on<string>(region, "function () { return this.innerText; }");
}

const SUM = "def suma(a, b):\n    return a + b", PRINT = "print(suma(2, 3))";
const SUM_PAGE: Block[] = ["inicio", py(SUM), "entre fragmentos", py(PRINT), "final"];
const THREE: Block[] = [py("a = 1\nb = 2"), "uno", py("c = 3"), "dos", py("d = 4"), "final"];
const FILES: Block[] = [py("a = 1"), js("let b;", { file: "util.js" }), py("c = 3"), "final"];

describe("RF-38: los tres modos de ejecución desde la página", () => {
  const cases = [
    ["Python", py("print('A')"), py("print('B')")],
    ["JavaScript", js("console.log('A')"), js("console.log('B')")],
  ] as const;
  const fresh = async () => { await p.reload(); await ensureSpace(p); }; // sin ningún intérprete cargado
  it("JavaScript también se ejecuta después de Python", async () => {
    await fresh();
    await codePage("modos orden", [py("print('A')"), js("console.log('B')"), "final"]);
    for (const [n, letter] of ["A", "B"].entries()) {
      await press("button", "Ejecutar", n);
      const out = `document.querySelectorAll('[data-code-block]')[${n}].querySelector('[data-run-output]')`;
      await p.waitFor(out, 180_000);
      expect((await p.eval<string>(`${out}.innerText`)).split("\n")[0]).toBe(letter);
    }
  }, 200_000);

  it.each(cases)("%s: archivo completo, este fragmento e independiente", async (name, a, b) => {
    await fresh();
    await codePage(`modos ${name}`, [a, "medio", b, { ...a, text: a.text.replace("A", "C"), file: "" }, "final"]);
    const letters = async (n: number) => {
      const out = `document.querySelectorAll('[data-code-block]')[${n}].querySelector('[data-run-output]')`;
      await p.waitFor(out, 180_000); // la primera vez carga el intérprete
      const text = await p.eval<string>(`${out}.innerText`);
      await press("button", "Limpiar");
      const seen = text.split("\n").filter((l) => /^[ABC]$/.test(l));
      expect(seen, `salida: ${text}`).not.toEqual([]);
      return seen;
    };
    await press("button", "Ejecutar", 1);
    expect(await letters(1), "clic principal").toEqual(["A", "B"]);
    await press("button", "Opciones de ejecución", 1); await press("menuitem", "Ejecutar archivo completo");
    expect(await letters(1), "archivo completo").toEqual(["A", "B"]);
    await press("button", "Opciones de ejecución", 1); await press("menuitem", "Ejecutar este fragmento");
    expect(await letters(1), "este fragmento").toEqual(["B"]);
    await press("button", "Ejecutar", 2);
    expect(await letters(2), "independiente").toEqual(["C"]);
  }, 400_000);
});

describe("RF-45/46/48: abrir la vista y ver el archivo entero", () => {
  it("con el botón: ocupa la ventana, une los fragmentos y deja el cursor en el fragmento de origen", async () => {
    await codePage("vista boton", SUM_PAGE);
    await open(1);
    const view = await get("dialog", "Archivo completo: main.py");
    expect(await on(view, "function () { const r = this.getBoundingClientRect(); return [r.x, r.y, r.width - innerWidth, r.height - innerHeight].map(Math.round); }")).toEqual([0, 0, 0, 0]);
    await get("textbox", "Código de main.py");
    expect(await inEditor(), "el foco va al editor").toBe(true);
    expect(await fragments()).toEqual([SUM, PRINT]);
    expect(await statusText()).toContain("Línea 3, columna 1");
    expect(await statusText()).toContain("Fragmento 2/2");
    expect(await statusText()).toContain("Python");
    await close();
    expect(await blocks(), "abrir y cerrar no cambia nada").toEqual(SUM_PAGE);
  });

  it("con doble clic en la etiqueta del archivo", async () => {
    await codePage("vista doble clic", SUM_PAGE);
    await clickText("main.py · 1/2", 2);
    await get("dialog", "Archivo completo: main.py");
    expect(await fragments()).toEqual([SUM, PRINT]);
    expect(await statusText()).toContain("Fragmento 1/2");
  });

  it("desde un bloque independiente: un solo fragmento, sin separadores, y sigue independiente", async () => {
    await codePage("vista independiente", [py("x = 1", { file: "" }), py("y = 2"), "final"]);
    await open(0);
    await get("tab", /^Independiente/);
    await get("tab", /^main\.py/);
    expect(await fragments()).toEqual(["x = 1"]);
    expect(await separators()).toBe(0);
    await caretAfter("x = 1"); await type("0;");
    await close();
    expect(await blocks()).toEqual([py("x = 10;", { file: "" }), py("y = 2"), "final"]);
  });

  it("numera de corrido y los separadores se pueden ocultar sin perder el fragmento actual", async () => {
    await codePage("vista numeros", [py(SUM), "medio", py("print(suma)\nprint(a)"), "final"]);
    await open();
    expect(await lineNumbers()).toEqual([1, 2, 3, 4]);
    expect(await separators()).toBe(2);
    expect(await on<string>(await editor(), "function () { return this.innerText; }")).toMatch(/fragmento 1\/2[^]*fragmento 2\/2/);
    await press("button", "Ajustes del editor"); await press("switch", "Mostrar límites entre fragmentos"); await key("Escape");
    await get("dialog", VIEW);
    expect(await separators()).toBe(0);
    expect(await lineNumbers()).toEqual([1, 2, 3, 4]);
    await caretAfter("print(suma)");
    expect(await statusText()).toContain("Fragmento 2/2");
    await press("button", "Ajustes del editor"); await press("switch", "Mostrar límites entre fragmentos"); await key("Escape");
    expect(await separators()).toBe(2);
  });
});

describe("RF-47/53/58: editar y aplicar al cerrar", () => {
  const EDITED: Block[] = ["inicio", py("def suma(a, b):\n    return a + b + 1;"), "entre fragmentos", py("print(suma(2, 3));"), "final"];

  it("Esc aplica sin preguntar, los párrafos no se mueven, un solo Ctrl+Z lo deshace y lo aplicado se guarda", async () => {
    await codePage("vista aplicar", SUM_PAGE);
    await open();
    await caretAfter("a + b"); await type(" + 1;");
    await caretAfter("suma(2, 3))"); await type(";");
    expect(await blocks(), "la página no cambia mientras se edita").toEqual(SUM_PAGE);
    await key("Escape");
    await gone("dialog"); await gone("alertdialog");
    expect(await blocks()).toEqual(EDITED);
    await onPage("z");
    expect(await blocks(), "un Ctrl+Z").toEqual(SUM_PAGE);
    await onPage("z", CTRL | SHIFT);
    expect(await blocks(), "rehacer").toEqual(EDITED);
    await sleep(2500); // autoguardado
    await p.reload(); await ensureSpace(p); await openFromTree(p, "vista aplicar"); await sleep(800);
    expect(await blocks(), "tras recargar").toEqual(EDITED);
  });

  it("deshacer y rehacer dentro de la vista usan su propio historial", async () => {
    await codePage("vista historial", SUM_PAGE);
    await onPage("End", 0); await type(" editado");
    const before = [...SUM_PAGE.slice(0, -1), "final editado"];
    expect(await blocks()).toEqual(before);
    await open();
    await caretAfter("a + b"); await type(" + 1;");
    await key("z", CTRL);
    expect(await fragments()).toEqual([SUM, PRINT]);
    await key("z", CTRL | SHIFT);
    expect(await fragments()).toEqual([`${SUM} + 1;`, PRINT]);
    await key("z", CTRL); await key("y", CTRL);
    expect(await fragments()).toEqual([`${SUM} + 1;`, PRINT]);
    for (let i = 0; i < 4; i++) await key("z", CTRL);
    expect(await fragments()).toEqual([SUM, PRINT]);
    expect(await blocks(), "deshacer en la vista no llega a la página").toEqual(before);
    await close();
    expect(await blocks()).toEqual(before);
  });

  it("borrar todo el texto conserva los bloques vacíos", async () => {
    await codePage("vista vacio", SUM_PAGE);
    await open();
    await key("a", CTRL); await key("Delete");
    expect(await fragments()).toEqual(["", ""]);
    await close();
    expect(await blocks()).toEqual(["inicio", py(""), "entre fragmentos", py(""), "final"]);
    await onPage("z");
    expect(await blocks()).toEqual(SUM_PAGE);
  });
});

// Va aquí y no al final: el árbol no pinta todas las páginas cuando hay muchas, y esta se vuelve a abrir desde él.
describe("RF-53: recargar con la vista abierta", () => {
  it("lo escrito en la vista está al volver, en todos los archivos y con los fragmentos divididos", async () => {
    await codePage("vista sin cerrar", FILES);
    await sleep(2500); // la página ya está guardada: lo que se pone a prueba es lo que se escribe después
    await open();
    await caretAfter("a = 1"); await key("Enter", CTRL | SHIFT); await type("z = 9;");
    await press("tab", "util.js"); await caretAfter("let b;"); await type(" b = 1;");
    await sleep(1500); // el mismo margen con el que la página ya guarda lo suyo
    await p.reload(); await ensureSpace(p); await openFromTree(p, "vista sin cerrar"); await sleep(800);
    expect(await blocks()).toEqual([py("a = 1"), py("z = 9;"), js("let b; b = 1;", { file: "util.js" }), py("c = 3"), "final"]);
  });

  const DONE: Block[] = [py("a = 1"), py("z = 9;"), js("let b; b = 1;", { file: "util.js" }), py("c = 3"), "final"];
  /** Página ya guardada, con la vista abierta y sin aplicar: un fragmento dividido y otro archivo editado. */
  const edited = async (title: string) => {
    await codePage(title, FILES);
    await sleep(2500);
    await open();
    await caretAfter("a = 1"); await key("Enter", CTRL | SHIFT); await type("z = 9;");
    await press("tab", "util.js"); await caretAfter("let b;"); await type(" b = 1;");
  };
  const back = async (title: string) => { await ensureSpace(p); await openFromTree(p, title); await sleep(1200); };
  const reload = async (title: string) => { await p.reload(); await back(title); };

  it("lo recuperado se deshace en un solo paso y no reaparece al recargar otra vez", async () => {
    await edited("vista borrador deshacer"); await sleep(1500);
    await reload("vista borrador deshacer");
    expect(await blocks()).toEqual(DONE);
    await onPage("z");
    expect(await blocks(), "un Ctrl+Z").toEqual(FILES);
    await sleep(1500); // autoguardado
    await reload("vista borrador deshacer");
    expect(await blocks(), "no reaparece").toEqual(FILES);
  });

  it("dos recargas seguidas sin esperar no pierden ni duplican lo escrito", async () => {
    await edited("vista doble recarga"); await sleep(1500);
    await p.reload();
    await reload("vista doble recarga");
    expect(await blocks()).toEqual(DONE);
    await sleep(1500);
    await reload("vista doble recarga");
    expect(await blocks(), "una sola vez").toEqual(DONE);
  });

  it("cerrar la vista y recargar en el acto conserva lo aplicado, una sola vez", async () => {
    await edited("vista cierre recarga"); await sleep(500);
    await press("button", CLOSE); // sin la pausa de `close`: el guardado de la página puede no haber terminado
    await reload("vista cierre recarga");
    expect(await blocks()).toEqual(DONE);
    await sleep(1500);
    await reload("vista cierre recarga");
    expect(await blocks(), "una sola vez").toEqual(DONE);
  });

  it("otra pestaña no puede editar el espacio ni aplica el borrador de la vista abierta en esta", async () => {
    await edited("vista dos pestanas"); await sleep(700);
    const other = await web.open();
    try {
      await other.waitFor("document.body.innerText.includes('Este espacio está abierto para editar en otra ventana o pestaña')", 20_000);
      expect(await other.eval<boolean>("!!document.querySelector('.bn-editor')")).toBe(false);
    } finally { await other.close(); }
    await close(); await sleep(1500);
    expect(await blocks()).toEqual(DONE);
    await reload("vista dos pestanas");
    expect(await blocks(), "una sola vez").toEqual(DONE);
  });
});

describe("RF-49: dividir, unir y reordenar", () => {
  const SPLIT = ["a = 1", "b = 2", "c = 3", "d = 4"], WHOLE = ["a = 1\nb = 2", "c = 3", "d = 4"];

  it("con el menú, y cada acción se deshace sola", async () => {
    await codePage("vista menu", THREE);
    await open();
    await caretAfter("a = 1");
    await fragmentAction(1, "Dividir en el cursor");
    expect(await fragments()).toEqual(SPLIT);
    await announced("Fragmento dividido. Ahora hay 4.");
    await fragmentAction(2, "Unir con el anterior");
    expect(await fragments()).toEqual(WHOLE);
    await announced("Fragmentos unidos. Ahora hay 3.");
    await fragmentAction(2, "Unir con el siguiente");
    expect(await fragments()).toEqual(["a = 1\nb = 2", "c = 3\nd = 4"]);
    await fragmentAction(2, "Subir fragmento");
    expect(await fragments()).toEqual(["c = 3\nd = 4", "a = 1\nb = 2"]);
    await announced("Fragmento 2 movido a la posición 1 de 2");
    await fragmentAction(1, "Bajar fragmento");
    await (await inEditor() ? Promise.resolve() : caretAfter("a = 1"));
    const undone: string[][] = [];
    for (let i = 0; i < 5; i++) { await key("z", CTRL); undone.push(await fragments()); }
    expect(undone).toEqual([["c = 3\nd = 4", "a = 1\nb = 2"], ["a = 1\nb = 2", "c = 3\nd = 4"], WHOLE, SPLIT, WHOLE]);
    await close();
    expect(await blocks()).toEqual(THREE);
  });

  it("con el teclado, y en la página solo se mueven los fragmentos", async () => {
    await codePage("vista teclas", THREE);
    await open();
    await caretAfter("a = 1"); await key("Enter", CTRL | SHIFT);
    expect(await fragments()).toEqual(SPLIT);
    await caretAfter("b = 2"); await key("Backspace", CTRL | SHIFT);
    expect(await fragments()).toEqual(WHOLE);
    await caretAfter("d = 4"); await key("ArrowUp", ALT | SHIFT);
    expect(await fragments()).toEqual(["a = 1\nb = 2", "d = 4", "c = 3"]);
    await key("ArrowDown", ALT | SHIFT);
    expect(await fragments()).toEqual(WHOLE);
    const handle = await get("button", "Mover fragmento 3");
    await on(handle, "function () { this.focus(); }");
    await key("ArrowUp"); await key("ArrowUp"); // el asa sigue con el foco tras moverse
    expect(await fragments()).toEqual(["d = 4", "a = 1\nb = 2", "c = 3"]);
    await close();
    expect(await blocks(), "los párrafos se quedan en su sitio").toEqual([py("d = 4"), "uno", py("a = 1\nb = 2"), "dos", py("c = 3"), "final"]);
    await onPage("z");
    expect(await blocks()).toEqual(THREE);
  });

  it("dividir crea un bloque del mismo archivo y unir elimina el sobrante", async () => {
    await codePage("vista dividir", THREE);
    await open();
    await caretAfter("a = 1"); await key("Enter", CTRL | SHIFT);
    await caretAfter("d = 4"); await key("Backspace", CTRL | SHIFT);
    await close();
    expect(await blocks()).toEqual([py("a = 1"), py("b = 2"), "uno", py("c = 3\nd = 4"), "dos", "final"]);
    await onPage("z");
    expect(await blocks()).toEqual(THREE);
  });

  it("arrastrando el asa; Esc cancela el arrastre sin cerrar la vista", async () => {
    await codePage("vista arrastre", THREE);
    await open();
    const top = async () => { const { x, y } = await centerOf(await get("group", "Fragmento 1 de 3")); return { x, y: y - 6 }; };
    const from = await centerOf(await get("button", "Mover fragmento 3"));
    const to = await top();
    await p.mouse("mousePressed", from.x, from.y);
    for (let i = 1; i <= 10; i++) { await p.mouse("mouseMoved", from.x, from.y + ((to.y - from.y) * i) / 10); await sleep(25); }
    await key("Escape");
    await p.mouse("mouseReleased", from.x, to.y); await sleep(300);
    expect(await fragments(), "arrastre cancelado").toEqual(WHOLE);
    await get("dialog", VIEW);
    await p.drag(await centerOf(await get("button", "Mover fragmento 3")), { x: from.x, y: (await top()).y }); await sleep(300);
    expect(await fragments()).toEqual(["d = 4", "a = 1\nb = 2", "c = 3"]);
    const end = await on<Point>(await editor(), "function () { const b = [...this.querySelectorAll('pre')].at(-1).getBoundingClientRect(); return { x: b.x, y: b.bottom - 3 }; }");
    await p.drag(await centerOf(await get("button", "Mover fragmento 1")), { x: from.x, y: end.y }); await sleep(300);
    expect(await fragments()).toEqual(WHOLE);
    await close();
    expect(await blocks()).toEqual(THREE);
  });

  it("Retroceso y Supr en un límite no unen y la barra de estado explica por qué", async () => {
    await codePage("vista limite", THREE);
    await open(1); // el cursor nace al inicio del segundo fragmento
    await key("Backspace");
    expect(await fragments()).toEqual(WHOLE);
    await announced("Los fragmentos no se unen al borrar");
    await key("End"); await key("Delete");
    expect(await fragments()).toEqual(WHOLE);
    await close();
    expect(await blocks()).toEqual(THREE);
  });
});

describe("RF-52: ejecutar con el texto sin aplicar", () => {
  it.each([
    ["Python", [py("a = 20"), "medio", py("print(a + 1)"), "final"]],
    ["JavaScript", [js("const a = 20;"), "medio", js("console.log(a + 1)"), "final"]],
  ] as [string, Block[]][])("%s", async (name, list) => {
    await codePage(`vista ejecutar ${name}`, list);
    await open();
    await caretAfter("a + 1"); await type("00");
    expect(await runInView()).toContain("120");
    expect(await blocks(), "la página sigue como estaba").toEqual(list);
    await press("button", "Limpiar");
    await gone("region", OUTPUT);
    await get("dialog", VIEW);
  }, 300_000);
});

describe("RF-50/51: buscar, moverse y editar como en un editor de código", () => {
  it("buscar recorre las coincidencias y reemplazar todo es un solo paso", async () => {
    const before = ["nodo = 1\nNodo = 2", "print(nodo)"];
    await codePage("vista buscar", [py(before[0]!), "medio", py(before[1]!), "final"]);
    await open();
    await key("f", CTRL);
    await get("search", /^/);
    const box = await get("textbox", "Buscar en el archivo");
    expect(await focused(box)).toBe(true);
    await type("nodo"); await announced("1 de 3");
    await key("Enter"); await announced("2 de 3");
    await key("Enter", SHIFT); await announced("1 de 3");
    await press("checkbox", "Distinguir mayúsculas y minúsculas"); await announced("de 2");
    await key("h", CTRL);
    await press("textbox", "Reemplazar con"); await type("rama");
    await press("button", "Reemplazar todo");
    expect(await fragments()).toEqual(["rama = 1\nNodo = 2", "print(rama)"]);
    await announced("Se reemplazaron 2 coincidencias.");
    await announced("Sin coincidencias");
    expect(await on(await get("button", "Siguiente"), "function () { return this.disabled || this.getAttribute('aria-disabled') === 'true'; }")).toBe(true);
    await press("button", "Cerrar la barra"); await gone("search");
    expect(await inEditor(), "al cerrar la barra el foco vuelve al editor").toBe(true);
    await key("z", CTRL);
    expect(await fragments()).toEqual(before);
  });

  it("ir a línea lleva a otro fragmento; un número fuera de rango va al extremo", async () => {
    await codePage("vista linea", SUM_PAGE);
    await open();
    const go = async (n: string) => { await key("g", CTRL); await get("spinbutton", "Número de línea"); await type(n); await key("Enter"); };
    await go("3");
    await gone("spinbutton");
    expect(await inEditor()).toBe(true);
    expect(await statusText()).toContain("Línea 3, columna 1");
    expect(await statusText()).toContain("Fragmento 2/2");
    await go("1");
    expect(await statusText()).toContain("Línea 1, columna 1");
    await go("999");
    expect(await statusText()).toContain("Línea 3,");
  });

  it("plegar oculta el cuerpo, conserva la numeración y se abre al ir a una línea de dentro", async () => {
    await codePage("vista plegar", [py("def suma(a, b):\n    return a + b\nprint(suma)"), "final"]);
    await open();
    const shown = async () => on<string>(await editor(), "function () { return this.innerText; }");
    await caretAfter("def"); await key("p", CTRL | ALT);
    expect(await shown()).not.toContain("return");
    expect(await lineNumbers()).toEqual([1, 3]);
    await press("button", "Desplegar desde la línea 1");
    expect(await shown()).toContain("return");
    await press("button", "Plegar desde la línea 1");
    expect(await shown()).not.toContain("return");
    await key("g", CTRL); await type("2"); await key("Enter");
    expect(await shown()).toContain("return");
    await close();
    expect(await blocks(), "plegar no cambia el texto").toEqual([py("def suma(a, b):\n    return a + b\nprint(suma)"), "final"]);
  });

  it("comentar, también con la «/» del teclado español (Shift+7), y avisar si el lenguaje no tiene comentarios", async () => {
    await codePage("vista comentar", [py("a = 1\nb = 2"), js("{}", { file: "datos.json", language: "json" }), "final"]);
    await open();
    await caretAfter("b = 2"); await key("/", CTRL);
    expect(await fragments()).toEqual(["a = 1\n# b = 2"]);
    await p.key("/", "Digit7", 55, CTRL | SHIFT); await sleep(200);
    expect(await fragments()).toEqual(["a = 1\nb = 2"]);
    await press("tab", /^datos\.json/);
    await caretAfter("{}"); await key("/", CTRL);
    expect(await fragments()).toEqual(["{}"]);
    await announced("Este lenguaje no tiene comentarios.");
  });

  it("Alt+flechas mueve líneas sin salir del fragmento", async () => {
    await codePage("vista mover", THREE);
    await open();
    await caretAfter("a = 1"); await key("ArrowDown", ALT);
    expect(await fragments()).toEqual(["b = 2\na = 1", "c = 3", "d = 4"]);
    await key("ArrowDown", ALT);
    expect((await fragments())[0], "no cruza el límite").toBe("b = 2\na = 1");
    await key("ArrowUp", ALT);
    expect((await fragments())[0]).toBe("a = 1\nb = 2");
  });

  it("Tab y Shift+Tab sangran la selección y Enter conserva la sangría", async () => {
    await codePage("vista sangria", [py("total = 1\nb = 2"), "medio", py("c = 3"), "final"]);
    await open();
    await caretAfter("total = 1"); await key("Home"); await key("End", CTRL | SHIFT); // selecciona hasta el final del archivo: cruza el límite
    await key("Tab");
    expect(await fragments()).toEqual(["  total = 1\n  b = 2", "  c = 3"]);
    expect(await inEditor(), "Tab no saca el foco del editor").toBe(true);
    await key("Tab", SHIFT);
    expect(await fragments()).toEqual(["total = 1\nb = 2", "c = 3"]);
    await caretAfter("c = 3"); await key("Tab"); // sin selección, hasta la siguiente parada
    expect((await fragments())[1]).toBe("c = 3 ");
    await key("z", CTRL);
    await key("Enter"); await type("if c:"); await key("Enter"); await type("d = 4;"); await key("Enter"); await type("e = 5;");
    expect((await fragments())[1], "sangría automática").toBe("c = 3\nif c:\n  d = 4;\n  e = 5;");
  });

  it("sugiere nombres de otro fragmento y cierra los pares", async () => {
    await codePage("vista pares", [py("total = 1"), "medio", py("c = 3"), "final"]);
    await open();
    await caretAfter("c = 3"); await key("Enter"); await type("tot");
    await get("listbox", "Sugerencias de código");
    await key("Tab");
    expect(await fragments()).toEqual(["total = 1", "c = 3\ntotal"]);
    await type("("); expect((await fragments())[1]).toBe("c = 3\ntotal()");
    await key("Enter");
    expect((await fragments())[1]).toBe("c = 3\ntotal(\n  \n)");
  });
});

describe("RF-50/59: pestañas", () => {
  it("cambiar de pestaña conserva los cambios y el historial; al cerrar se aplica todo en un paso", async () => {
    await codePage("vista pestanas", FILES);
    await open();
    await get("tablist", "Archivos de la página");
    await caretAfter("a = 1"); await type("0;");
    await get("tab", /^main\.py,? con cambios$/);
    await get("tab", "util.js");
    await press("tab", "util.js");
    await get("textbox", "Código de util.js");
    expect(await fragments()).toEqual(["let b;"]);
    await caretAfter("let b;");
    expect(await statusText(), "el primer clic tras cambiar de pestaña coloca el cursor").toContain("Línea 1, columna 7");
    await type(" b = 1;");
    await press("tab", /^main\.py/);
    expect(await fragments()).toEqual(["a = 10;", "c = 3"]);
    await caretAfter("a = 10;"); await key("z", CTRL);
    expect(await fragments(), "cada pestaña deshace lo suyo").toEqual(["a = 1", "c = 3"]);
    await get("tab", "main.py"); // sin cambios otra vez
    await key("y", CTRL);
    await close();
    expect(await blocks()).toEqual([py("a = 10;"), js("let b; b = 1;", { file: "util.js" }), py("c = 3"), "final"]);
    await onPage("z");
    expect(await blocks()).toEqual(FILES);
  });

  it("«+» crea un archivo y su bloque queda al final de la página", async () => {
    await codePage("vista nuevo", FILES);
    await open();
    await press("button", "Nuevo archivo");
    await get("textbox", TAB_FIELD); await sleep(200);
    await key("Enter"); await announced("Escribe un nombre para el archivo.");
    await type("MAIN.py"); await key("Enter");
    await announced("Ya hay un archivo llamado «MAIN.py» en esta página.");
    await key("a", CTRL); await type("nuevo.js"); await key("Enter");
    await get("textbox", "Código de nuevo.js");
    expect(await fragments()).toEqual([""]);
    if (!(await inEditor())) await clickAt(await centerOf(await editor()));
    await type("let z;");
    await close();
    expect(await blocks()).toEqual([...FILES, js("let z;", { file: "nuevo.js" })]);
    await onPage("z");
    expect(await blocks()).toEqual(FILES);
  });

  it("renombrar con doble clic o F2 cambia todos los fragmentos; Esc cancela y un nombre duplicado se rechaza", async () => {
    await codePage("vista renombrar", FILES);
    await open();
    await clickAt(await centerOf(await get("tab", "main.py")), 2);
    await get("textbox", TAB_FIELD); await sleep(200);
    await type("util.js"); await key("Enter");
    await announced("Ya hay un archivo llamado «util.js» en esta página.");
    await key("Escape");
    await gone("textbox", TAB_FIELD);
    await get("dialog", VIEW); await get("tab", "main.py");
    await press("tab", "main.py"); await on(await get("tab", "main.py"), "function () { this.focus(); }"); await key("F2");
    await get("textbox", TAB_FIELD); await sleep(200);
    await type("suma.py"); await key("Enter");
    await get("tab", /^suma\.py/); await get("dialog", "Archivo completo: suma.py");
    await close();
    expect(await blocks()).toEqual(FILES.map((b) => (typeof b !== "string" && b.file === "main.py" ? { ...b, file: "suma.py" } : b)));
    await onPage("z");
    expect(await blocks()).toEqual(FILES);
  });
});

describe("RF-60: la página cambia con la vista abierta", () => {
  const BANNER = "La página cambió mientras editabas";
  const banner = () => p.eval<number>(`[...document.querySelectorAll('[role=alert]')].filter((e) => e.textContent.includes(${JSON.stringify(BANNER)})).length`);

  it("«Recargar» trae la versión de la página y Ctrl+Z recupera la mía", async () => {
    await codePage("vista recargar", SUM_PAGE);
    await open();
    await caretAfter("a + b"); await type(" + 1;");
    expect(await banner()).toBe(0);
    await changeOutside(PRINT, "print('fuera')");
    await announced(BANNER);
    expect(await inEditor(), "el aviso no roba el foco").toBe(true);
    await press("button", "Recargar");
    expect(await fragments()).toEqual([SUM, "print('fuera')"]);
    expect(await banner()).toBe(0);
    await caretAfter("def"); await key("z", CTRL);
    expect((await fragments())[0]).toBe(`${SUM} + 1;`);
  });

  it("«Conservar mis cambios» cierra el aviso, vuelve a salir con otro cambio y cerrar no pisa lo de fuera", async () => {
    await codePage("vista conservar", SUM_PAGE);
    await open();
    await caretAfter("a + b"); await type(" + 1;");
    await changeOutside(PRINT, "print('fuera')");
    await announced(BANNER);
    await press("button", "Conservar mis cambios");
    expect(await banner()).toBe(0);
    expect((await fragments())[0]).toBe(`${SUM} + 1;`);
    await changeOutside("print('fuera')", "print('otra vez')");
    await announced(BANNER);
    await close(); // sin contestar
    expect(await blocks()).toEqual(["inicio", py(`${SUM} + 1;`), "entre fragmentos", py("print('otra vez')"), "final"]);
  });
});

describe("RF-56: teclado y foco", () => {
  it("Esc cierra solo lo de más arriba: sugerencias, búsqueda y vista", async () => {
    await codePage("vista esc", [py("total = 1"), "final"]);
    await open();
    await key("f", CTRL); await get("search", /^/);
    await caretAfter("total = 1"); await key("Enter"); await type("tot");
    await get("listbox", "Sugerencias de código");
    await key("Escape");
    await gone("listbox"); expect([await count("search"), await count("dialog", VIEW)]).toEqual([1, 1]);
    await key("Escape");
    await gone("search"); expect([await inEditor(), await count("dialog", VIEW)]).toEqual([true, 1]);
    await press("button", "Más opciones del archivo"); await get("menuitem", /^Ir a la línea/); await key("Escape");
    await gone("menuitem"); await get("dialog", VIEW);
    await key("g", CTRL); await get("spinbutton", "Número de línea"); await key("Escape");
    await gone("spinbutton"); expect([await inEditor(), await count("dialog", VIEW)]).toEqual([true, 1]);
    await key("Escape");
    await gone("dialog");
    expect(await blocks()).toEqual([py("total = 1\ntot"), "final"]);
  });

  it("F6 recorre barra, editor, salida y estado; Tab no saca el foco de la vista", async () => {
    await codePage("vista f6", [js("console.log('A')"), "final"]);
    await open();
    expect(await on(await editor(), "function () { return (this.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' '); }")).toContain("F6");
    await runInView();
    const areas: [string, Name, string][] = [["textbox", EDITOR, "editor"], ["region", OUTPUT, "salida"], ["group", STATUS, "estado"], ["toolbar", "Herramientas del archivo", "barra"], ["tablist", "Archivos de la página", "barra"]];
    const area = async () => { for (const [role, name, label] of areas) if (await focused(await get(role, name))) return label; return "ninguna"; };
    await caretAfter("console");
    const visited = [await area()];
    for (const modifiers of [0, 0, 0, 0, SHIFT]) { await key("F6", modifiers); visited.push(await area()); }
    expect(visited).toEqual(["editor", "salida", "estado", "barra", "editor", "barra"]);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      await key((await inEditor()) ? "F6" : "Tab");
      expect(await focused(await get("dialog", VIEW)), `el foco salió de la vista en el paso ${i}`).toBe(true);
      seen.add(await p.eval<string>("document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent"));
    }
    expect([...seen], "Tab llega a cerrar").toContain(CLOSE);
  });

  const inPage = () => p.eval<boolean>("!!document.activeElement?.closest('.bn-editor')");

  it("al cerrar el foco vuelve a quien la abrió, o al editor si ese bloque ya no existe", async () => {
    await codePage("vista foco", THREE);
    await open(1); await key("Escape"); await gone("dialog"); await sleep(300);
    expect(await focused(await get("button", OPEN, 1)), "al botón del segundo bloque").toBe(true);
    await open(2); await key("Backspace", CTRL | SHIFT); await key("Escape"); await gone("dialog"); await sleep(300);
    expect(await blocks()).toEqual([py("a = 1\nb = 2"), "uno", py("c = 3\nd = 4"), "dos", "final"]);
    expect(await inPage(), "el bloque que la abrió se unió con otro").toBe(true);
  });

  it("«Ajustes del código…» la abre con los ajustes desplegados: un Esc los cierra, el siguiente cierra la vista", async () => {
    await codePage("vista foco ajustes", THREE);
    await press("button", "Más opciones del código", 0); await press("menuitem", "Ajustes del código…");
    await get("combobox", "Tamaño de letra"); // los ajustes ya desplegados
    await key("Escape"); await gone("combobox", "Tamaño de letra"); await get("dialog", VIEW); // Esc cierra solo los ajustes
    await key("Escape"); await gone("dialog"); await sleep(300);
    expect(await inPage(), "el foco no se pierde: el menú que la abrió ya no existe").toBe(true);
  });
});

describe("RF-55: fragmento oculto", () => {
  it("se ve, se edita y se ejecuta en la vista, y sigue oculto al cerrar", async () => {
    const list: Block[] = [js("const a = 20;", { hidden: true }), "medio", js("console.log(a + 1)"), "final"];
    await codePage("vista oculto", list);
    await clickText("app.js · 1/2 · oculto", 2);
    await get("dialog", VIEW);
    expect(await fragments()).toEqual(["const a = 20;", "console.log(a + 1)"]);
    await get("StaticText", /oculto en la página/);
    await caretAfter("a = 20"); await type("0");
    expect(await runInView()).toContain("201");
    await close();
    expect(await blocks()).toEqual([js("const a = 200;", { hidden: true }), ...list.slice(1)]);
    await get("StaticText", /app\.js · 1\/2 · oculto|app\.js, fragmento 1 de 2 · oculto/);
  }, 120_000);
});

describe("RF-54/57: ajustes y colores", () => {
  it("los ajustes se conservan al recargar la aplicación", async () => {
    await codePage("vista ajustes", THREE);
    await open();
    await press("button", "Ajustes del editor");
    const pick = async (box: Name, option: string) => { await press("combobox", box); await press("menuitemradio", option); };
    await pick(/^Tema/, "Nord"); await pick("Tamaño de letra", "18 px");
    await press("switch", "Ajustar líneas largas"); await press("switch", "Mostrar límites entre fragmentos");
    await press("radio", "Tabulador"); await press("radio", "4");
    const applied = async () => on(await editor(), "function () { const s = getComputedStyle(this.querySelector('pre code') ?? this.querySelector('pre')); return [s.fontSize, s.whiteSpace, document.documentElement.dataset.codeTheme]; }");
    expect(await applied()).toEqual(["18px", "pre-wrap", "nord"]);
    await p.reload(); await ensureSpace(p); await codePage("vista ajustes 2", THREE); // son de la persona, no de la página
    try {
      await open();
      expect(await applied()).toEqual(["18px", "pre-wrap", "nord"]);
      expect(await statusText()).toContain("Tabulador: 4");
      expect(await separators()).toBe(0);
      await caretAfter("d = 4"); await key("Home"); await key("Tab");
      expect((await fragments())[2]).toBe("\td = 4");
    } finally { await p.eval("localStorage.removeItem('vnote:codeEditor'); localStorage.removeItem('vnote:codeTheme')"); await p.reload(); await ensureSpace(p); } // los demás casos usan los valores por defecto
  });

  /** Textos visibles con menos de 4,5:1 sobre su fondo real. El código coloreado y lo desactivado no cuentan. */
  const lowContrast = (scope: string) => p.eval<string[]>(`(() => {
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
    const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] / 255 + b[i] * (1 - a[3] / 255)).concat(255);
    const back = (e) => { const c = e ? rgba(getComputedStyle(e).backgroundColor) : [255, 255, 255, 255]; return c[3] === 255 ? c : over(c, back(e.parentElement)); };
    const light = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const out = []; let seen = 0;
    for (const root of document.querySelectorAll(${JSON.stringify(scope)})) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t; (t = walk.nextNode());) {
        const e = t.parentElement, r = document.createRange(); r.selectNode(t); const box = r.getBoundingClientRect();
        if (!t.data.trim() || box.width < 2 || box.height < 2 || e.closest('pre [class^=tok], pre code, .sr-only, :disabled, [aria-disabled=true], style')) continue;
        const bg = back(e), [a, b] = [light(over(rgba(getComputedStyle(e).color), bg)), light(bg)].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05);
        seen++; if (ratio < 4.5) out.push(t.data.trim().slice(0, 40) + ' ' + ratio.toFixed(2));
      }
    }
    return seen ? out : ['no hay texto que medir en ${scope}'];
  })()`);
  const dracula = async () => {
    await p.eval("localStorage.setItem('vnote:codeTheme', 'dracula')");
    await p.reload(); await ensureSpace(p);
    expect(await p.eval<number>("(() => { const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--c-canvas'); c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[0]; })()"), "la app está en claro").toBeGreaterThan(200);
  };
  /** El tema se aplica al cargar el editor, así que se comprueba con la página ya abierta. */
  const isDracula = async () => expect(await p.eval<string>("document.documentElement.dataset.codeTheme")).toBe("dracula");
  const PAGE: Block[] = [js("const a = 20;"), "medio", js("console.log(a + 1); console.error('mal')"), js("const c = 1;", { hidden: true }), js("let z;", { file: "" }), "final"];
  afterEach(() => p.eval("localStorage.removeItem('vnote:codeTheme')"));

  it("con Dracula y la app en claro se leen la cabecera, la línea oculta y la salida en la página", async () => {
    await dracula();
    await codePage("contraste pagina", PAGE); await isDracula();
    await press("button", "Ejecutar", 1);
    await p.waitFor("document.querySelector('.bn-editor [data-run-output]')", 60_000);
    expect(await lowContrast(".bn-editor [data-code-block]")).toEqual([]);
  }, 120_000);

  it("y en la vista: barras, separadores, búsqueda, salida y estado", async () => {
    await dracula();
    await codePage("contraste vista", PAGE); await isDracula();
    await open(1);
    await runInView();
    await key("h", CTRL); await get("search", /^/); await type("console");
    expect(await lowContrast("[role=dialog]")).toEqual([]);
  }, 120_000);
});

describe("Página bloqueada", () => {
  it("la vista es de solo lectura: no escribe ni ofrece acciones que cambien el archivo, pero busca y ejecuta", async () => {
    const list: Block[] = [js("const a = 20;"), "medio", js("console.log(a + 1)"), "final"];
    await codePage("vista bloqueada", list);
    await LOCK();
    await open();
    await get("StaticText", "Solo lectura");
    expect(await on(await editor(), "function () { return [this.getAttribute('aria-readonly'), this.isContentEditable]; }")).toEqual(["true", false]);
    await caretAfter("a = 20"); await type("0"); await key("Enter"); await key("Backspace"); await key("/", CTRL); await key("Enter", CTRL | SHIFT);
    expect(await fragments()).toEqual(["const a = 20;", "console.log(a + 1)"]);
    for (const name of ["Nuevo archivo", /^Mover fragmento/, /^Acciones del fragmento/, /^Reemplazar/, CLOSE]) expect(await count("button", name), String(name)).toBe(0);
    await press("button", "Más opciones del archivo");
    expect(await count("menuitem", /^(Renombrar|Dividir|Unir|Subir|Bajar|Comentar)/)).toBe(0);
    await get("menuitem", /^Descargar archivo/); await key("Escape");
    await key("f", CTRL); await get("textbox", "Buscar en el archivo"); await type("console"); await announced("1 de 1");
    await key("Escape");
    expect(await runInView()).toContain("21");
    await press("button", "Cerrar"); await gone("dialog");
    expect(await blocks()).toEqual(list);
  }, 120_000);
});

describe("RF-39 a RF-43: archivos desde la cabecera", () => {
  const LIST: Block[] = [py("a = 1"), "medio", js("let b;", { file: "util.js" }), js("suelto", { file: "", language: "text" }), py("c = 3"), "final"];
  const fileMenu = (n: number) => press("button", /^Archivo del bloque: /, n);
  /** Filas del menú de archivos abierto: nombre, con «✓» delante si está marcada. */
  const rows = async () => {
    await get("menuitem", "Nuevo archivo…");
    return Promise.all((await find("menuitemradio")).map(async (r) => `${(await on<string>(r, "function () { return this.getAttribute('aria-checked'); }")) === "true" ? "✓ " : ""}${r.name}`));
  };
  const languageLocked = async (n: number) => on<boolean>(await get("combobox", "Lenguaje del bloque", n), "function () { return this.disabled; }");
  const labels = () => p.eval<string[]>("[...document.querySelectorAll('.bn-editor [data-code-block] .sr-only')].map((e) => e.textContent).filter((t) => /fragmento \\d|Independiente/.test(t))");

  it("un solo menú con «Independiente», cada archivo con lenguaje y fragmentos, y «Nuevo archivo…»", async () => {
    await codePage("cabecera menu", LIST);
    expect(await p.eval<number>("document.querySelectorAll('.bn-editor datalist, .bn-editor input[list]').length"), "sin el campo de nombre con sugerencias").toBe(0);
    expect(await count("button", /^Archivo del bloque: /)).toBe(4);
    await fileMenu(0);
    expect(await rows()).toEqual(["Independiente", "✓ main.py Python · 2 fragmentos", "util.js JavaScript · 1 fragmento"]);
    await key("Escape");
    await fileMenu(2);
    expect(await rows()).toEqual(["✓ Independiente", "main.py Python · 2 fragmentos", "util.js JavaScript · 1 fragmento"]);
    await key("Escape");
    await fileMenu(0); await press("menuitemradio", /^main\.py/); // elegir el que ya tiene no cambia nada
    expect(await blocks()).toEqual(LIST);
  });

  it("elegir un archivo adopta su lenguaje, lo bloquea y toma el lugar de la página; un archivo sin fragmentos desaparece", async () => {
    await codePage("cabecera elegir", LIST);
    expect(await languageLocked(2)).toBe(false);
    await fileMenu(2); await press("menuitemradio", /^main\.py/);
    expect((await blocks())[3]).toEqual(py("suelto"));
    expect(await labels(), "el orden es el de la página").toEqual(["main.py, fragmento 1 de 3", "util.js, fragmento 1 de 1", "main.py, fragmento 2 de 3", "main.py, fragmento 3 de 3"]);
    expect([await languageLocked(0), await languageLocked(1), await languageLocked(2), await languageLocked(3)]).toEqual([false, false, true, true]);
    await fileMenu(1); await press("menuitemradio", "Independiente");
    await fileMenu(0);
    expect(await rows()).toEqual(["Independiente", "✓ main.py Python · 3 fragmentos"]);
    await key("Escape");
    // El primer fragmento manda: cambiar su lenguaje cambia el de todo el archivo.
    await press("combobox", "Lenguaje del bloque", 0); await press("menuitemradio", "SQL");
    expect((await blocks()).filter((b) => typeof b !== "string" && b.file === "main.py").map((b) => (b as Code).language)).toEqual(["sql", "sql", "sql"]);
  });

  it("crear pide el nombre en la cabecera, renombrar cambia todos los fragmentos y se rechazan los nombres vacíos o duplicados", async () => {
    await codePage("cabecera nombres", LIST);
    await fileMenu(2); await press("menuitem", "Nuevo archivo…");
    const field = await get("textbox", "Nombre del archivo"); await sleep(200);
    expect([await focused(field), await count("dialog")], "en línea, sin diálogo").toEqual([true, 0]);
    await key("Enter"); await announced("Escribe un nombre para el archivo.");
    await type("  "); await key("Enter"); await announced("Escribe un nombre para el archivo.");
    await key("a", CTRL); await type("UTIL.js"); await key("Enter"); await announced("Ya hay un archivo llamado «UTIL.js» en esta página.");
    expect(await blocks()).toEqual(LIST);
    await key("a", CTRL); await type("nuevo.ts"); await key("Enter");
    expect((await blocks())[3]).toEqual({ text: "suelto", file: "nuevo.ts", language: "typescript", hidden: false });
    await press("button", "Más opciones del código", 0); await press("menuitem", "Renombrar archivo…");
    await get("textbox", "Nombre del archivo"); await sleep(200);
    await type("util.js"); await key("Enter"); await announced("Ya hay un archivo llamado «util.js» en esta página.");
    await key("a", CTRL); await type("suma.py"); await key("Enter");
    expect((await blocks()).flatMap((b) => (typeof b === "string" ? [] : [b.file]))).toEqual(["suma.py", "util.js", "nuevo.ts", "suma.py"]);
    await onPage("z");
    expect((await blocks()).flatMap((b) => (typeof b === "string" ? [] : [b.file])), "renombrar es un solo paso").toEqual(["main.py", "util.js", "nuevo.ts", "main.py"]);
  });

  it("cada archivo se ejecuta aparte: ni sus variables ni un import llegan a otro", async () => {
    await codePage("cabecera aparte", [
      js("globalThis.compartida = 1; console.log('primero');", { file: "a.js" }), js("console.log(typeof compartida);", { file: "b.js" }), js("import { x } from './a.js'; console.log('importado');", { file: "c.js" }),
      py("compartida = 1\nprint('primero')", { file: "a.py" }), py("print('compartida' in globals())", { file: "b.py" }), py("import a\nprint('importado')", { file: "c.py" }), "final",
    ]);
    const outputs: string[] = [];
    for (let n = 0; n < 6; n++) {
      await press("button", "Ejecutar", n);
      const out = `document.querySelectorAll('[data-code-block]')[${n}].querySelector('[data-run-output]')`;
      await p.waitFor(out, 180_000);
      outputs.push((await p.eval<string>(`${out}.innerText`)).split("\n")[0]!);
    }
    expect([outputs[0], outputs[1], outputs[3], outputs[4]]).toEqual(["primero", "undefined", "primero", "False"]);
    expect([outputs[2], outputs[5]].filter((o) => o === "importado"), `import: ${outputs[2]} / ${outputs[5]}`).toEqual([]);
  }, 200_000);
});

describe("RF-55: descargar el archivo completo", () => {
  /** Guarda nombre y texto de cada descarga sin tocar la carpeta de descargas. */
  const capture = () => p.eval(`(() => { window.__down = []; const texts = new Map(), make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { const u = make(b); texts.set(u, b.text()); return u; };
    HTMLAnchorElement.prototype.click = function () { const name = this.download; void texts.get(this.href).then((t) => window.__down.push([name, t])); }; })()`);
  const downloads = async (n: number) => { await p.waitFor(`window.__down.length === ${n}`, 5000); return p.eval<[string, string][]>("window.__down"); };

  it("desde la cabecera y desde la vista incluye los fragmentos ocultos; en la vista, con lo que aún no se aplicó", async () => {
    await codePage("descargar", [js("const a = 20;\n\n  // ñ «á»"), "medio", js("const oculto = 1;", { hidden: true }), js(""), js("console.log(a);"), "final"]);
    await capture();
    const whole = "const a = 20;\n\n  // ñ «á»\nconst oculto = 1;\n\nconsole.log(a);";
    await press("button", "Opciones de ejecución", 0); await press("menuitem", "Descargar archivo");
    expect(await downloads(1)).toEqual([["app.js", whole]]);
    await open(0);
    await caretAfter("const oculto = 1"); await type("5");
    await press("button", "Más opciones del archivo"); await press("menuitem", /^Descargar archivo/);
    expect((await downloads(2))[1]).toEqual(["app.js", whole.replace("oculto = 1", "oculto = 15")]);
    await close();
    await p.reload(); await ensureSpace(p); // quita la captura de descargas
  });

  it("un lenguaje que no se ejecuta también se descarga, desde «Más»", async () => {
    await codePage("descargar texto", [js("uno", { file: "notas.txt", language: "text" }), js("dos", { file: "notas.txt", language: "text", hidden: true }), "final"]);
    await capture();
    await press("button", "Más opciones del código", 0); await press("menuitem", "Descargar archivo");
    expect(await downloads(1)).toEqual([["notas.txt", "uno\ndos"]]);
    await p.reload(); await ensureSpace(p);
  });
});

describe("RF-56: auditoría de accesibilidad", () => {
  it("axe no encuentra infracciones graves en la vista con la búsqueda y la salida abiertas", async () => {
    const { readFileSync } = await import("node:fs");
    await codePage("vista axe", [js("const a = 20;"), "medio", js("console.log(a + 1)"), "final"]);
    await open(); await runInView(); await key("f", CTRL); await get("search", /^/);
    await p.eval(readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8"));
    expect(await p.eval("axe.run({ include: [['[role=dialog]']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }).then((r) => r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(' | ')))")).toEqual([]);
  }, 120_000);
});
