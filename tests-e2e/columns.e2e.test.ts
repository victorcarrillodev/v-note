// Spec 018 §5 Columnas (RF-61 a RF-71): anchos medidos, tirador, barra flotante, teclado, deshacer, recarga y vista apilada, en Chrome real.
// Textos y comportamiento: docs/specs/018-v-note-fixtures/design-columnas.md (§4 a §9).
// Los anchos se comprueban en pantalla (píxeles) y en el documento (prop `width`, porcentaje, de cada `column`).
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { startWeb, ensureSpace, newPage, openFromTree, type Web } from "./webHarness";
import type { Page } from "./cdp";

// Textos de la interfaz en es-MX (diseño §8). Cada acción es la lista de controles que hay que pulsar, uno tras otro.
const BAR = "Opciones de las columnas";
const RATIO = "Proporción: "; // el nombre sigue con los números actuales: «Proporción: 50 / 50»
const RESET = "Restablecer a partes iguales", ADD = "Agregar columna", ADD_MAX = "Agregar columna (máximo 3)";
const WIDTH = (n: number) => `Ancho de la columna ${n} en porcentaje`;
const MORE = (n: number) => `Más opciones de la columna ${n}`;
const HANDLE = (a: number) => `Ancho entre las columnas ${a} y ${a + 1}`;
const LEFT = (n: number) => [MORE(n), "Mover a la izquierda"], RIGHT = (n: number) => [MORE(n), "Mover a la derecha"];
const REMOVE = (n: number) => [MORE(n), "Quitar columna"], REMOVE_MIN = "Quitar columna Mínimo 2";
const RATIOS: Record<number, string[]> = { 2: ["50 / 50", "33 / 67", "67 / 33", "25 / 75", "75 / 25"], 3: ["33 / 33 / 33", "50 / 25 / 25", "25 / 50 / 25", "25 / 25 / 50"] };
const ROW = ".vn-columns", COLUMN = ".vn-column";
const MIN = 15;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const q = (v: unknown) => JSON.stringify(v);

let web: Web, p: Page;
beforeAll(async () => {
  web = await startWeb(4361, 9561);
  p = await web.open();
  await p.send("Page.addScriptToEvaluateOnNewDocument", { source: IN_PAGE }); // sigue ahí tras recargar
  await p.eval(IN_PAGE);
  await ensureSpace(p);
}, 300_000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
beforeEach(async () => {
  await viewport(1280);
  // Una prueba que falla puede dejar un menú o un arrastre a medias.
  await pointer("mouseReleased", { x: 2, y: 2 });
  await p.key("Escape", "Escape", 27);
});
const viewport = async (width: number) => { await p.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(400); };

// ───────────────────────── Dentro de la página
type Handle = { x: number; y: number; name: string; now: number; min: number; max: number; tabIndex: number; cursor: string; shown: boolean; free: boolean; focused: boolean; ring: boolean };
type Measure = { pct: number[]; left: number[]; right: number[]; top: number[]; bottom: number[]; row: { left: number; right: number; top: number; bottom: number } };
const IN_PAGE = `(() => {
  const row = () => document.querySelector('.bn-editor ${ROW}');
  const columns = () => [...row().querySelectorAll('${COLUMN}')];
  const shown = (e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility !== 'visible') return false; for (let a = e; a; a = a.parentElement) if (+getComputedStyle(a).opacity < 0.1) return false; return true; };
  const alpha = (c) => c !== 'transparent' && !/,\\s*0\\)$|\\/\\s*0\\)$/.test(c);
  // Un tirador invisible también «está»: solo cuenta si él o algo suyo pinta fondo, borde, sombra o icono.
  const painted = (e) => shown(e) && (e.tagName === 'svg' || [null, '::before', '::after'].some((x) => { const s = getComputedStyle(e, x); return (!x || s.content !== 'none') && +s.opacity >= 0.1 && (alpha(s.backgroundColor) || (s.borderLeftStyle !== 'none' && parseFloat(s.borderLeftWidth) > 0 && alpha(s.borderLeftColor)) || s.boxShadow !== 'none'); }));
  const name = (e) => (e.getAttribute('aria-label') ?? (e.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim() ?? '') || (e.labels?.[0]?.textContent ?? e.innerText ?? '').replace(/\\s+/g, ' ').trim();
  const handles = () => [...(row()?.closest('.vn-column-row')?.querySelectorAll(':scope > [role=separator][aria-orientation=vertical]') ?? [])].filter((e) => e.getBoundingClientRect().width);
  const doc = () => document.querySelector('.bn-editor').editor.state.doc;
  window.__c = {
    row, columns, handles, name, shown,
    measure: () => { const r = columns().map((c) => c.getBoundingClientRect()), sum = r.reduce((a, b) => a + b.width, 0), o = row().getBoundingClientRect();
      return { pct: r.map((b) => +(b.width / sum * 100).toFixed(2)), left: r.map((b) => b.left), right: r.map((b) => b.right), top: r.map((b) => b.top), bottom: r.map((b) => b.bottom), row: { left: o.left, right: o.right, top: o.top, bottom: o.bottom } }; },
    handleInfo: () => handles().map((e) => { const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, n = (k) => e.hasAttribute(k) ? Number(e.getAttribute(k)) : null;
      return { x, y, name: name(e), now: n('aria-valuenow'), min: n('aria-valuemin'), max: n('aria-valuemax'), tabIndex: e.tabIndex, cursor: getComputedStyle(e).cursor, shown: [e, ...e.querySelectorAll('*')].some(painted), free: e.contains(document.elementFromPoint(x, y)), focused: document.activeElement === e, ring: (getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) > 0) || getComputedStyle(e).boxShadow !== 'none' }; }),
    bars: () => [...document.querySelectorAll('[role=toolbar]')].filter((e) => name(e) === ${q(BAR)} && shown(e)),
    bar: () => __c.bars()[0],
    // Un control de la barra o del menú que abrió. Un nombre que acaba en «: » es solo el principio.
    control: (label) => [__c.bar(), ...document.querySelectorAll('[role=menu], [role=dialog], [role=listbox]')].filter(Boolean).flatMap((s) => [...s.querySelectorAll('button, input, [role^=menuitem], [role=radio], [role=option]')]).find((e) => (label.endsWith(': ') ? name(e).startsWith(label) : name(e) === label) && shown(e)),
    saved: () => { const out = []; doc().descendants((n) => { if (n.type.name === 'column') out.push(n.attrs.width ?? null); }); return out; },
    // Bloques con texto de cada columna, en orden: «tipo:texto»; con ids para comprobar que son los mismos y no copias.
    content: (ids) => { const out = []; doc().descendants((n) => { if (n.type.name === 'column') { const own = []; n.descendants((b, _pos, parent) => { if (b.isTextblock && b.textContent) own.push(b.type.name + ':' + b.textContent + (ids ? '#' + parent.attrs.id : '')); }); out.push(own); } }); return out; },
    text: () => document.querySelector('.bn-editor').innerText,
    lines: () => { let n = 0; doc().descendants((b) => { if (b.isTextblock) n++; }); return n; },
    /** Qué tiene el foco: el nombre del control o «TEXTO» si es el editor. */
    active: () => (document.activeElement.matches('.bn-editor') ? 'TEXTO' : name(document.activeElement)),
    picked: () => [...(__c.bar()?.querySelectorAll('[role=radio]') ?? [])].findIndex((e) => e.getAttribute('aria-checked') === 'true') + 1,
    marked: () => columns().map(painted),
    menu: () => [...document.querySelectorAll('[role=menu] [role^=menuitem]')].map(name),
    status: () => row()?.closest('.vn-column-row')?.querySelector(':scope > [role=status]')?.textContent ?? '',
    alert: () => [...(__c.bar()?.querySelectorAll('[role=alert]') ?? [])].filter(shown).map((e) => e.textContent).join(),
    slash: () => [...document.querySelectorAll('.bn-suggestion-menu [role=option], .bn-suggestion-menu-item')].map((e) => e.innerText.split('\\n')[0].trim()),
  };
})()`;

// ───────────────────────── Ratón y teclado
type Point = { x: number; y: number };
const SHIFT = 8, CTRL = 2;
/** Ratón real. Al mover, el botón solo va pulsado si se está arrastrando. */
let at: Point = { x: 2, y: 2 };
async function pointer(type: "mouseMoved" | "mousePressed" | "mouseReleased", to: Point, o: { down?: boolean; modifiers?: number } = {}) {
  const pressed = type === "mousePressed" || (type === "mouseMoved" && o.down === true);
  await p.send("Input.dispatchMouseEvent", { type, ...to, button: type === "mouseMoved" && !o.down ? "none" : "left", buttons: pressed ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : 1, modifiers: o.modifiers ?? 0 });
  at = to;
}
/** Recorre el camino como lo haría una mano: lo que se esconde al salir de la fila se esconde aquí también. */
async function glide(to: Point, o: { down?: boolean; modifiers?: number; steps?: number } = {}) {
  const from = at, steps = o.steps ?? 6;
  for (let i = 1; i <= steps; i++) { await pointer("mouseMoved", { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }, o); await sleep(o.down ? 60 : 20); }
}
async function clickAt(to: Point) { await glide(to); await pointer("mousePressed", to); await pointer("mouseReleased", to); await sleep(300); }
/** Centro del elemento de `expr`; exige que nada lo tape. */
async function centerOf(expr: string, what: string): Promise<Point> {
  await p.waitFor(`!!(${expr})`, 3000).catch(() => { throw new Error(`No aparece: ${what}`); });
  await sleep(150);
  const r = await p.eval<Point & { free: boolean }>(`(() => { const e = ${expr}, r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, free: e.contains(document.elementFromPoint(x, y)) }; })()`);
  expect(r.free, `otro elemento tapa «${what}»`).toBe(true);
  return r;
}
const paragraph = (text: string) => `[...document.querySelectorAll('.bn-editor .bn-inline-content')].find((e) => e.innerText.trim().startsWith(${q(text)}))`;
/** Clic al final de un texto de la página. */
async function clickText(text: string) {
  const r = await centerOf(paragraph(text), text);
  await clickAt(r);
  await p.key("End", "End", 35);
  await sleep(100); // el editor se entera del cursor un instante después que el navegador
}
/** Teclas de verdad: el menú «/» y ocultar la barra al escribir dependen de ellas (`typeText` solo inserta). */
async function type(text: string) {
  for (const ch of text) {
    await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch });
    await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
  }
}
/** Enter en un botón: sin `text` Chrome no lo activa. */
const activate = async () => { await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await sleep(300); };
const tab = async (modifiers = 0) => { await p.key("Tab", "Tab", 9, modifiers); await sleep(80); };
const esc = async () => { await p.key("Escape", "Escape", 27); await sleep(300); };
/** Escribe «/» donde está el cursor y elige con el teclado la opción `title`. */
async function slash(title: string) {
  await type("/");
  await p.waitFor("__c.slash().length", 3000);
  await type(title);
  await p.waitFor(`__c.slash()[0] === ${q(title)}`, 3000).catch(() => { throw new Error(`El menú «/» no ofrece «${title}»`); });
  await p.key("Enter", "Enter", 13);
  await sleep(500);
}
const away = async () => { await glide({ x: 4, y: 890 }); await sleep(500); };
/** Quita el foco y el ratón de la fila. */
const idle = async () => { await p.click('[aria-label="Título de la página"]'); await away(); };

// ───────────────────────── La página
type Item = string | { type: string; attrs?: Record<string, unknown>; text: string };
const TWO: Item[][] = [["izquierda"], ["derecha"]];
const THREE: Item[][] = [["uno"], ["dos"], ["tres"]];
/** Página nueva con una fila de columnas y, debajo, `rest` (texto u otras filas), escrita en el documento fuera del historial. `widths`: anchos ya guardados. */
async function columnsPage(title: string, columns: Item[][], widths?: number[], rest: (string | Item[][])[] = ["final"]) {
  await newPage(p, title);
  await p.eval(`(() => { const { view } = document.querySelector('.bn-editor').editor, { schema, doc, tr } = view.state, widths = ${q(widths ?? null)};
    const id = () => ({ id: crypto.randomUUID() });
    const block = (b) => { const { type, attrs, text } = typeof b === 'string' ? { type: 'paragraph', text: b } : b; return { type: 'blockContainer', attrs: id(), content: [{ type, attrs, content: text ? [{ type: 'text', text }] : [] }] }; };
    const row = (columns, widths) => ({ type: 'columnList', attrs: id(), content: columns.map((c, i) => ({ type: 'column', attrs: { ...id(), ...(widths ? { width: widths[i] } : {}) }, content: c.map(block) })) });
    view.dispatch(tr.replaceWith(0, doc.content.size, schema.nodeFromJSON({ type: 'blockGroup', content: [row(${q(columns)}, widths), ...${q(rest)}.map((r) => (typeof r === 'string' ? block(r) : row(r)))] })).setMeta('addToHistory', false)); })()`);
  await sleep(400);
  const texts = [columns, ...rest.filter((r) => typeof r !== "string")].flat().map((c) => c.map((b) => (typeof b === "string" ? `paragraph:${b}` : `${b.type}:${b.text}`)));
  expect(await content(), "andamiaje: la página no quedó con las columnas pedidas").toEqual(texts);
}
const measure = () => p.eval<Measure>("__c.measure()");
const handles = () => p.eval<Handle[]>("__c.handleInfo()");
const saved = () => p.eval<(number | null)[]>("__c.saved()");
/** Dónde está el cursor: «texto@posición». */
const caret = () => p.eval<string>("(() => { const a = document.querySelector('.bn-editor').editor.prosemirrorState.selection.$anchor; return a.parent.textContent + '@' + a.parentOffset; })()");
const content = (ids = false) => p.eval<string[][]>(`__c.content(${ids})`);

/** Las columnas miden eso (en %), llenan la fila sin salirse y, si hay anchos guardados, dicen lo mismo y suman 100. */
async function expectWidths(expected: number[], tolerance = 1) {
  const m = await measure(), what = `midió ${m.pct.join(" / ")}, se esperaba ${expected.join(" / ")}`;
  expect(m.pct.length, what).toBe(expected.length);
  m.pct.forEach((v, i) => expect(Math.abs(v - expected[i]!), what).toBeLessThanOrEqual(tolerance));
  expect(Math.abs(m.left[0]! - m.row.left), "la primera columna no empieza en la fila").toBeLessThanOrEqual(1);
  expect(Math.abs(m.right.at(-1)! - m.row.right), "la última columna no termina en la fila").toBeLessThanOrEqual(1);
  const doc = await saved();
  if (doc.every((w) => w === null)) return expect(m.pct.every((v) => Math.abs(v - 100 / m.pct.length) <= 1), `el documento no guarda ningún ancho y ${what}`).toBe(true);
  expect(doc.reduce<number>((a, b) => a + Number(b), 0), `anchos guardados: ${q(doc)}`).toBeCloseTo(100, 0);
  doc.forEach((w, i) => expect(Math.abs(Number(w) - m.pct[i]!), `guardado ${q(doc)}, ${what}`).toBeLessThanOrEqual(1));
}

// ───────────────────────── Tirador
/** Lleva el ratón al espacio entre las columnas `i` e `i + 1` y espera al tirador. Entra por la orilla izquierda, la que nunca tapa el asa. */
async function hoverGap(i = 0): Promise<Handle> {
  const m = await measure(), y = (m.row.top + m.row.bottom) / 2;
  await glide({ x: m.right[i]! + 3, y });
  await sleep(250);
  await glide({ x: (m.right[i]! + m.left[i + 1]!) / 2, y }, { steps: 3 });
  await p.waitFor(`__c.handleInfo()[${i}]?.shown`, 2500).catch(() => { throw new Error(`No aparece el tirador ${i + 1} (role=separator vertical) al pasar el cursor entre las columnas ${i + 1} y ${i + 2}`); });
  return (await handles())[i]!;
}
/** Agarra el tirador `i` (en su centro o en `from`) y lo lleva hasta que su columna izquierda deba medir `percent`, sin soltar. */
async function hold(i: number, percent: number, modifiers = 0, from?: Point) {
  const h = from ?? await hoverGap(i), m = await measure();
  expect(await p.eval<boolean>(`!!__c.handles()[${i}]?.contains(document.elementFromPoint(${h.x}, ${h.y}))`), "otro elemento tapa el tirador").toBe(true);
  const sum = m.right.reduce((a, r, k) => a + r - m.left[k]!, 0);
  await glide(h, { steps: 2 });
  await pointer("mousePressed", h, { modifiers });
  await glide({ x: h.x + ((percent - m.pct[i]!) / 100) * sum, y: h.y + 3 }, { down: true, modifiers, steps: 14 }); // ~850 ms: más que el agrupado del historial
}
const release = async (modifiers = 0) => { await pointer("mouseReleased", at, { modifiers }); await sleep(400); };
async function drag(i: number, percent: number, modifiers = 0, from?: Point) { await hold(i, percent, modifiers, from); await release(modifiers); }
async function focusHandle(i = 0) {
  await hoverGap(i);
  await p.eval(`__c.handles()[${i}].focus()`);
  expect((await handles())[i]?.focused, "el tirador no recibe el foco").toBe(true);
}
const VK = { End: 35, Home: 36, ArrowLeft: 37, ArrowRight: 39, ArrowDown: 40 };
const arrow = async (key: keyof typeof VK, modifiers = 0) => { await p.key(key, key, VK[key], modifiers); await sleep(60); };

// ───────────────────────── Barra
const barShown = () => p.eval<boolean>("!!__c.bar()");
/** Clic en el primer texto de la columna `n` (desde 1) y espera a la barra. Sin teclas: escribir la oculta. */
async function openBar(n = 1) {
  const text = (await content())[n - 1]![0]!.split(":")[1]!;
  await clickAt(await centerOf(paragraph(text), text));
  await p.waitFor("__c.bar()", 2500).catch(() => { throw new Error(`No aparece la barra flotante (role=toolbar «${BAR}») al hacer clic en la columna ${n}`); });
}
/** Pulsa los controles, uno tras otro, con el ratón: primero de lado y luego hacia arriba, para no salir antes de la fila. */
async function press(...path: string[]) {
  for (const label of path) { const to = await centerOf(`__c.control(${q(label)})`, label); await glide({ x: to.x, y: at.y }, { steps: 3 }); await clickAt(to); }
  await sleep(300);
}
/** Desde la columna `n`: abre la barra y pulsa. */
async function act(path: string[], n = 1) { await openBar(n); await press(...path); }
/** Si el control está desactivado (tiene que existir). Cierra lo que abrió para verlo. */
async function disabled(path: string[], n = 1): Promise<boolean> {
  await openBar(n);
  await press(...path.slice(0, -1));
  const label = path.at(-1)!, off = await p.eval<boolean | null>(`(() => { const e = __c.control(${q(label)}); return e ? e.disabled === true || e.getAttribute('aria-disabled') === 'true' : null; })()`);
  await esc();
  if (off === null) throw new Error(`No aparece: ${label}`);
  return off;
}
/** Escribe en el campo de ancho de la columna `n`, sin confirmar. */
async function fillWidth(n: number, value: string) {
  await openBar(n);
  await press(WIDTH(n));
  await p.eval("document.activeElement.select()");
  if (value) await p.typeText(value); else await p.key("Delete", "Delete", 46);
}
const enter = async () => { await p.key("Enter", "Enter", 13); await sleep(400); };
async function typeWidth(n: number, value: string) { await fillWidth(n, value); await enter(); }
const field = (n: number) => p.eval<string>(`__c.control(${q(WIDTH(n))})?.value`);
const active = () => p.eval<string>("__c.active()");
const picked = () => p.eval<number>("__c.picked()");
const expectStatus = (text: string) => p.waitFor(`__c.status() === ${q(text)}`, 2000).catch(async () => { throw new Error(`Se esperaba el anuncio «${text}» y dice «${await p.eval("__c.status()")}»`); });
/** Abre la barra desde el teclado, con el cursor al final de `text`. */
async function adjust(text: string) {
  await clickText(text);
  await slash("Ajustar columnas");
  await p.waitFor(`__c.active().startsWith(${q(RATIO)})`, 2500).catch(async () => { throw new Error(`«Ajustar columnas» no enfoca la proporción; el foco está en «${await active()}»`); });
}
const undo = async () => { await clickText("final"); await p.key("z", "KeyZ", 90, CTRL); await sleep(500); };

// ═════════════════════════ Controles: pasan hoy y deben seguir pasando
describe("control: documentos sin anchos guardados", () => {
  it.each([["dos", TWO, [50, 50]], ["tres", THREE, [33.33, 33.33, 33.33]]] as const)("%s columnas salen a partes iguales y llenan la fila", async (_n, columns, widths) => {
    await columnsPage(`iguales ${_n}`, columns as Item[][]);
    await expectWidths([...widths], 0.5);
  });

  it("siguen a partes iguales al editarlas y al recargar", async () => {
    await columnsPage("iguales recarga", TWO);
    await clickText("izquierda"); await p.typeText(" y un texto bastante más largo que el de la otra columna, para que ocupe varias líneas");
    await sleep(1200);
    await expectWidths([50, 50], 0.5);
    await p.reload(); await ensureSpace(p); await openFromTree(p, "iguales recarga");
    await expectWidths([50, 50], 0.5);
  });

  it("por debajo de 640 px se apilan a lo ancho y al ensanchar vuelven a su lugar", async () => {
    await columnsPage("apiladas", THREE);
    await viewport(600);
    await expectStacked();
    await viewport(1280);
    await expectWidths([33.33, 33.33, 33.33], 0.5);
  });
});
async function expectStacked() {
  const m = await measure();
  m.left.forEach((l, i) => { expect(l).toBeCloseTo(m.row.left, 0); expect(m.right[i]).toBeCloseTo(m.row.right, 0); if (i) expect(m.top[i]!).toBeGreaterThanOrEqual(m.bottom[i - 1]! - 1); });
}

// ═════════════════════════ RF-66: el ancho guardado manda
describe("RF-66: ancho guardado en el bloque", () => {
  it.each([[TWO, [30, 70]], [THREE, [50, 25, 25]]])("una página con anchos guardados se abre con ellos (%#)", async (columns, widths) => {
    await columnsPage(`guardados ${widths.length}`, columns, widths);
    await expectWidths(widths);
  });

  it("los anchos se conservan al recargar", async () => {
    await columnsPage("recarga", THREE);
    await drag(0, 45, SHIFT);
    const { pct } = await measure();
    expect(pct[0]).toBeGreaterThan(40);
    await sleep(1200); // guardado
    await p.reload(); await ensureSpace(p); await openFromTree(p, "recarga");
    await expectWidths(pct, 0.5);
  });
});

// ═════════════════════════ RF-61, RF-62 y RF-65: tirador
describe("RF-61: tirador", () => {
  it("aparece al pasar el cursor entre dos columnas y se va al salir", async () => {
    await columnsPage("tirador cursor", TWO);
    await idle();
    expect((await handles()).filter((h) => h.shown), "sin cursor ni edición no debe verse").toEqual([]);
    const h = await hoverGap();
    expect(h.cursor).toMatch(/^(col|ew)-resize$/);
    await away();
    expect((await handles()).filter((x) => x.shown)).toEqual([]);
  });

  it("también se ve mientras se edita una columna", async () => {
    await columnsPage("tirador edición", THREE);
    await clickText("dos");
    await away();
    expect((await handles()).map((h) => h.shown)).toEqual([true, true]);
  });

  it("fila recién creada desde «/» (un renglón): se llega al tirador desde la columna 2 y se arrastra", async () => {
    await newPage(p, "recién creada");
    await p.eval("document.querySelector('.bn-editor').focus()");
    await slash("2 columnas");
    await p.waitFor("__c.columns().length === 2", 3000);
    const m = await measure(), y = (m.row.top + m.row.bottom) / 2, edge = { x: m.right[0]! + 3, y };
    expect(m.row.bottom - m.row.top, "andamiaje: la fila debía ser de un renglón").toBeLessThan(45);
    await glide({ x: m.left[1]! + 60, y });
    await p.waitFor(`Math.abs((document.querySelector('.bn-side-menu')?.getBoundingClientRect().right ?? 0) - ${m.left[1]}) < 12`, 5000); // el asa de la columna 2, en el espacio
    await glide(edge, { steps: 20 });
    await sleep(300);
    expect((await handles())[0]?.free, "al tocar el tirador, el asa se quita y deja libre toda la zona").toBe(true);
    await drag(0, 35, SHIFT, edge);
    await expectWidths([35, 65]);
  });

  it.each([1280, 900])("a %i px el asa de una columna no tapa el texto de la anterior", async (width) => {
    const long = "texto largo ".repeat(20).trim();
    await columnsPage(`asa ${width}`, [[`uno ${long}`], [`dos ${long}`], ["tres"]]);
    await viewport(width);
    const m = await measure();
    for (const [i, text] of [[1, "dos"], [2, "tres"]] as const) {
      await glide(await centerOf(paragraph(text), text));
      const side = "[...document.querySelectorAll('.bn-side-menu :is(button, [draggable=true])')].map((e) => e.getBoundingClientRect())";
      await p.waitFor(`Math.abs(Math.max(...${side}.map((r) => r.right)) - ${m.left[i]}) < 12`, 5000);
      expect(await p.eval<number>(`Math.min(...${side}.map((r) => r.left))`), `el asa de la columna ${i + 1} entra en la ${i}`).toBeGreaterThanOrEqual(m.right[i - 1]! - 0.5);
    }
  });

  it("dos columnas: el arrastre reparte el ancho entre ambas", async () => {
    await columnsPage("arrastre dos", TWO);
    await drag(0, 41);
    await expectWidths([41, 59], 1.5);
  });

  it.each([[0, 42, [42, 24.67, 33.33]], [1, 24, [33.33, 24, 42.67]]])("tres columnas: el tirador %i solo cambia las dos que toca", async (i, to, widths) => {
    await columnsPage(`arrastre tres ${i}`, THREE);
    const other = i === 0 ? 2 : 0, before = (await measure()).pct[other]!;
    await drag(i, to, SHIFT);
    await expectWidths(widths, 1.5);
    expect(Math.abs((await measure()).pct[other]! - before), "cambió la columna que no toca el tirador").toBeLessThanOrEqual(0.3);
  });
});

describe("arrastre en curso", () => {
  it("la etiqueta dice toda la fila, la barra se oculta y no se guarda nada hasta soltar", async () => {
    await columnsPage("en curso", THREE);
    await openBar(1);
    await hold(0, 42, SHIFT);
    expect(await p.eval<string>("__c.handles()[0].innerText.trim()")).toBe("42 / 25 / 33");
    expect(Math.abs((await measure()).pct[0]! - 42), "los anchos se ven cambiar").toBeLessThanOrEqual(1);
    expect(await barShown()).toBe(false);
    expect(await saved()).toEqual([null, null, null]);
    await release(SHIFT);
    await expectWidths([42, 24.67, 33.33]);
    expect(await p.eval<string>("__c.handles()[0].innerText.trim()"), "la etiqueta se va al soltar").toBe("");
  });

  it("el ajuste se marca con un ícono; al pulsar Shift a medio arrastre, desaparece", async () => {
    await columnsPage("marca de ajuste", TWO, [40, 60]);
    const label = () => p.eval<{ text: string; icon: boolean }>("(() => { const h = __c.handles()[0]; return { text: h.innerText.trim(), icon: !!h.querySelector('svg') }; })()");
    await hold(0, 49.8);
    expect(await label()).toEqual({ text: "50 / 50", icon: true });
    await glide({ x: at.x + 1, y: at.y }, { down: true, modifiers: SHIFT, steps: 2 });
    expect(await label()).toEqual({ text: "50 / 50", icon: false });
    await release(SHIFT);
  });

  it("Esc lo cancela y seguir moviendo no lo retoma", async () => {
    await columnsPage("cancelar", TWO, [40, 60]);
    await hold(0, 60);
    expect((await measure()).pct[0], "andamiaje: el arrastre no movió nada").toBeGreaterThan(55);
    await esc();
    await expectWidths([40, 60], 0.3);
    await glide({ x: at.x - 120, y: at.y }, { down: true });
    await expectWidths([40, 60], 0.3);
    await release();
    await expectWidths([40, 60], 0.3);
  });

  it("un clic, o moverlo menos de 4 px, no cambia nada", async () => {
    await columnsPage("clic suelto", TWO);
    const h = await hoverGap();
    await clickAt(h);
    await pointer("mousePressed", h); await glide({ x: h.x + 3, y: h.y }, { down: true, steps: 3 }); await release();
    expect(await saved()).toEqual([null, null]);
  });

  it("con el dedo: un toque muestra la barra, el tirador se arrastra y un gesto cancelado no cambia nada", async () => {
    await columnsPage("táctil", TWO);
    const touch = (kind: string, to?: Point) => p.send("Input.dispatchTouchEvent", { type: kind, touchPoints: to ? [{ x: to.x, y: to.y }] : [] });
    const swipe = async (dx: number, end: string) => { const h = (await handles())[0]!; await touch("touchStart", h); for (let i = 1; i <= 10; i++) { await touch("touchMove", { x: h.x + (dx * i) / 10, y: h.y }); await sleep(40); } await touch(end); await sleep(400); };
    await p.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    try {
      const r = await centerOf(paragraph("izquierda"), "izquierda");
      await touch("touchStart", r); await touch("touchEnd");
      await p.waitFor("__c.bar()", 2500).catch(() => { throw new Error("Un toque en la columna no muestra la barra"); });
      expect((await handles())[0]?.shown, "un toque muestra también la marca del tirador").toBe(true);
      await swipe(-100, "touchEnd");
      const { pct } = await measure();
      expect(pct[0]).toBeLessThan(45);
      await swipe(150, "touchCancel");
      await expectWidths(pct, 0.3);
    } finally { await p.send("Emulation.setTouchEmulationEnabled", { enabled: false }); }
  });
});

describe("RF-62: mínimo y ajuste", () => {
  it("ninguna columna baja de ~15 % aunque se arrastre más allá", async () => {
    await columnsPage("mínimo", TWO);
    await drag(0, 2, SHIFT);
    await expectWidths([MIN, 100 - MIN]);
    await drag(0, 98, SHIFT);
    await expectWidths([100 - MIN, MIN]);
  });

  it("tres columnas: el mínimo se respeta sin empujar a la tercera", async () => {
    await columnsPage("mínimo tres", THREE);
    await drag(1, 90, SHIFT);
    await expectWidths([33.33, 51.67, MIN]);
  });

  it.each([[34, 33.33], [66, 66.67], [25.7, 25], [74.3, 75]])("soltar en %d se ajusta a %d", async (to, snapped) => {
    await columnsPage(`ajuste ${to}`, TWO);
    await drag(0, to);
    await expectWidths([snapped, 100 - snapped], 0.5);
  });

  it("vuelve a 50/50 y a 33/33/33 al pasar cerca", async () => {
    await columnsPage("ajuste mitad", TWO, [40, 60]);
    await drag(0, 49.5);
    await expectWidths([50, 50], 0.5);
    await columnsPage("ajuste tercios", THREE, [45, 21.67, 33.33]);
    await drag(0, 34);
    await expectWidths([33.33, 33.33, 33.33], 0.5);
  });

  it("con Shift no se ajusta", async () => {
    await columnsPage("sin ajuste", TWO);
    await drag(0, 34, SHIFT);
    await expectWidths([34, 66], 0.4);
  });
});

describe("RF-65: teclado y accesibilidad", () => {
  it("el tirador es un separador vertical con nombre, valor y límites", async () => {
    await columnsPage("aria", THREE);
    await hoverGap(0);
    const list = await handles(), { pct } = await measure();
    expect(list).toHaveLength(2);
    list.forEach((h, i) => {
      expect(h.name).toBe(HANDLE(i + 1));
      expect(h.tabIndex).toBeGreaterThanOrEqual(0);
      expect(Math.abs(h.now - pct[i]!), "aria-valuenow es el ancho de la columna izquierda").toBeLessThanOrEqual(1);
      expect(Math.abs(h.min - MIN)).toBeLessThanOrEqual(1);
      expect(Math.abs(h.max - (pct[i]! + pct[i + 1]! - MIN)), "aria-valuemax deja el mínimo a la derecha").toBeLessThanOrEqual(1);
    });
    expect(await p.eval<string>("__c.handles()[0].getAttribute('aria-valuetext')")).toBe("Columna 1: 33 %, columna 2: 33 %");
  });

  it("las flechas mueven el ancho, respetan el mínimo y no tocan el texto", async () => {
    await columnsPage("flechas", TWO);
    const text = await content();
    await focusHandle();
    await arrow("ArrowRight");
    const wider = (await measure()).pct[0]!;
    expect(wider).toBeGreaterThan(50);
    expect(Math.abs((await handles())[0]!.now - wider)).toBeLessThanOrEqual(1);
    for (let i = 0; i < 3; i++) await arrow("ArrowLeft");
    expect((await measure()).pct[0]!).toBeLessThan(50);
    for (let i = 0; i < 90; i++) await arrow("ArrowLeft");
    await expectWidths([MIN, 100 - MIN]);
    expect((await handles())[0]!.focused, "el foco se queda en el tirador").toBe(true);
    expect(await content()).toEqual(text);
  });

  it("Shift + flecha mueve 5 %; Inicio y Fin van a los límites; sin ajuste a proporciones", async () => {
    await columnsPage("teclas del tirador", TWO, [34, 66]);
    await focusHandle();
    await arrow("ArrowLeft");
    expect(await saved(), "33 no salta a 33⅓").toEqual([33, 67]);
    await arrow("ArrowRight", SHIFT);
    expect(await saved()).toEqual([38, 62]);
    await arrow("Home");
    await expectWidths([MIN, 100 - MIN], 0.3);
    await arrow("End");
    await expectWidths([100 - MIN, MIN], 0.3);
  });

  it("enfocado se ve como al pasar el cursor: con su marca y sin contorno", async () => {
    await columnsPage("tirador enfocado", TWO);
    await adjust("izquierda");
    for (let i = 0; i < 8 && (await active()) !== HANDLE(1); i++) await tab();
    await glide({ x: 4, y: 890 }); await sleep(500);
    expect((await handles())[0]).toMatchObject({ focused: true, shown: true, ring: false });
  });
});

// ═════════════════════════ §7: recorrido con el teclado
describe("teclado de la barra", () => {
  it("«/» ofrece «Ajustar columnas» dentro de una columna, también con sangría, y las filas nuevas solo fuera", async () => {
    await columnsPage("menú de columnas", [["uno"], ["dos", "sangrado"]]);
    const offered = async (text: string) => {
      await clickText(text); await type("/"); await p.waitFor("__c.slash().length", 3000); await sleep(200);
      const titles = await p.eval<string[]>("__c.slash()");
      await esc(); await p.key("Backspace", "Backspace", 8);
      return ["Ajustar columnas", "2 columnas", "3 columnas"].filter((t) => titles.includes(t));
    };
    await clickText("sangrado"); await tab(); // Tab en el texto sigue siendo la sangría
    expect(await offered("dos")).toEqual(["Ajustar columnas"]);
    expect(await offered("sangrado")).toEqual(["Ajustar columnas"]);
    expect(await offered("final")).toEqual(["2 columnas", "3 columnas"]);
  });

  it("Tab recorre la barra y luego los tiradores, y vuelve al texto; Shift+Tab, al revés", async () => {
    await columnsPage("recorrido", THREE, [50, 30, 20]);
    await adjust("dos");
    expect(await content(), "«/» no deja texto suelto").toEqual([["paragraph:uno"], ["paragraph:dos"], ["paragraph:tres"]]);
    const seen = [await active()];
    while (seen.length < 12 && seen.at(-1) !== "TEXTO") { await tab(); seen.push(await active()); }
    expect(seen).toEqual([`${RATIO}50 / 30 / 20`, RESET, "2", WIDTH(2), MORE(2), HANDLE(1), HANDLE(2), "TEXTO"]);
    expect(await caret(), "el cursor vuelve a donde estaba").toBe("dos@3");
    await p.typeText("x");
    expect((await content())[1], "y se puede seguir escribiendo").toEqual(["paragraph:dosx"]);
    await adjust("dosx");
    for (let i = 0; i < 5; i++) await tab();
    expect(await active()).toBe(HANDLE(1));
    await tab(SHIFT);
    expect(await active()).toBe(MORE(2));
  });

  it("Esc cierra la barra, desde ella o desde un tirador, y devuelve el foco al texto", async () => {
    await columnsPage("cerrar con esc", TWO);
    for (const target of [RATIO, HANDLE(1)]) {
      await away();
      await adjust("derecha");
      for (let i = 0; i < 8 && !(await active()).startsWith(target); i++) await tab();
      expect(await active()).toContain(target);
      await esc();
      expect({ active: await active(), bar: await barShown() }).toEqual({ active: "TEXTO", bar: false });
    }
  });

  it("el menú de proporciones devuelve el foco a su botón, al elegir y con Esc", async () => {
    await columnsPage("proporción teclado", TWO, [40, 60]);
    await adjust("izquierda");
    await activate();
    for (let i = 0; i < 6 && (await active()) !== "50 / 50"; i++) await arrow("ArrowDown");
    await enter();
    await expectWidths([50, 50], 0.3);
    expect(await active()).toBe(`${RATIO}50 / 50`);
    await activate();
    expect(await p.eval<string[]>("__c.menu()")).toEqual(RATIOS[2]);
    await esc();
    expect({ active: await active(), bar: await barShown() }).toEqual({ active: `${RATIO}50 / 50`, bar: true });
  });

  it("si el botón usado se desactiva, el foco pasa a la proporción", async () => {
    await columnsPage("foco tras usar", TWO, [40, 60]);
    await adjust("izquierda");
    await tab();
    expect(await active()).toBe(RESET);
    await activate();
    expect(await active()).toBe(`${RATIO}50 / 50`);
    await tab();
    expect(await active()).toBe(ADD);
    await activate();
    expect(await active()).toBe(`${RATIO}33 / 33 / 33`);
    await expectStatus("Columna 3 agregada");
  });

  it("las flechas cambian la columna elegida en el selector", async () => {
    await columnsPage("selector teclado", THREE);
    await adjust("dos");
    for (let i = 0; i < 6 && (await active()) !== "2"; i++) await tab();
    await arrow("ArrowRight");
    expect({ active: await active(), picked: await picked() }).toEqual({ active: "3", picked: 3 });
  });
});

// ═════════════════════════ RF-63, RF-64, RF-67, RF-68 y RF-69: barra flotante
describe("RF-63: barra flotante", () => {
  it("sale con el cursor sobre la fila o con un clic, y se va al salir aunque el texto siga enfocado", async () => {
    await columnsPage("barra", TWO);
    await idle();
    expect(await barShown()).toBe(false);
    await glide(await centerOf(paragraph("derecha"), "derecha"));
    await p.waitFor("__c.bar()", 2500).catch(() => { throw new Error("No aparece la barra con el cursor sobre la fila"); });
    await away();
    expect(await barShown(), "se va al salir").toBe(false);
    await openBar(2);
    expect(await picked()).toBe(2);
    await away();
    expect({ bar: await barShown(), active: await active() }).toEqual({ bar: false, active: "TEXTO" });
  });

  it("queda justo encima de la fila, a su derecha, dentro de la ventana", async () => {
    await columnsPage("posición", THREE);
    for (const width of [1280, 900]) {
      await viewport(width);
      await openBar(1);
      const b = await p.eval<Measure["row"]>("(() => { const { left, right, top, bottom } = __c.bar().getBoundingClientRect(); return { left, right, top, bottom }; })()"), { row } = await measure();
      expect(Math.abs(b.right - row.right), `a ${width} px`).toBeLessThanOrEqual(1);
      expect(b.left).toBeGreaterThanOrEqual(8);
      expect(row.top - b.bottom, "no tapa el texto de la fila ni se separa de ella").toBeGreaterThanOrEqual(0);
      expect(row.top - b.bottom).toBeLessThanOrEqual(8);
      expect(b.bottom - b.top, "en una sola línea").toBeLessThan(50);
      await away();
    }
  });

  it("con una fila más alta que la ventana se queda arriba mientras la fila se vea", async () => {
    const lines = (name: string) => Array.from({ length: 40 }, (_, i) => `${name} ${i}.`);
    await columnsPage("fila alta", [lines("izq"), lines("der")], undefined, lines("final"));
    const scroll = async (text: string) => { await p.eval(`${paragraph(text)}.scrollIntoView({ block: 'center' })`); await sleep(400); };
    await scroll("izq 5.");
    await clickAt(await centerOf(paragraph("izq 5."), "izq 5."));
    await scroll("izq 25.");
    const gap = await p.eval<number | null>("__c.bar() ? __c.bar().getBoundingClientRect().top - document.querySelector('#contenido').getBoundingClientRect().top : null");
    expect(gap, "la barra desapareció con la fila a la vista").not.toBeNull();
    expect(gap!).toBeGreaterThanOrEqual(0);
    expect(gap!).toBeLessThan(40);
    await scroll("final 39.");
    expect(await barShown(), "la fila ya no se ve").toBe(false);
  });

  it("se oculta al escribir y vuelve al mover el ratón", async () => {
    await columnsPage("escribir", TWO);
    await openBar(1);
    await type("x");
    await sleep(500);
    expect(await barShown()).toBe(false);
    await glide({ x: at.x + 12, y: at.y });
    await p.waitFor("__c.bar()", 2500);
  });

  it("deja su sitio a la barra de formato y al menú «/»", async () => {
    await columnsPage("convivencia", TWO);
    await openBar(1);
    const word = await p.eval<Point>(`(() => { const r = ${paragraph("izquierda")}.getBoundingClientRect(); return { x: r.x + 15, y: r.y + r.height / 2 }; })()`);
    await glide(word);
    for (const clickCount of [1, 2]) for (const type of ["mousePressed", "mouseReleased"]) await p.send("Input.dispatchMouseEvent", { type, ...word, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount });
    await p.waitFor("getSelection().toString().trim() === 'izquierda'", 2000);
    await glide({ x: word.x + 10, y: word.y }); await sleep(500);
    expect(await barShown(), "con texto seleccionado").toBe(false);
    await openBar(2);
    await type("/");
    await p.waitFor("__c.slash().length", 3000);
    await glide({ x: at.x + 10, y: at.y }); await sleep(500);
    expect(await barShown(), "con el menú «/» abierto").toBe(false);
  });

  it("no sale al pasar por la fila arrastrando otro bloque", async () => {
    await columnsPage("arrastrar bloque", TWO);
    await glide(await centerOf(paragraph("final"), "final"));
    await p.waitFor("!!document.querySelector('.bn-side-menu [draggable=true]')", 5000);
    await sleep(300);
    const handle = await centerOf("document.querySelector('.bn-side-menu [draggable=true]')", "asa de «final»");
    await glide(handle); await pointer("mousePressed", handle);
    const to = await centerOf(paragraph("derecha"), "derecha");
    await glide(to, { down: true }); await sleep(500);
    expect(await barShown()).toBe(false);
    await glide(handle, { down: true }); await pointer("mouseReleased", handle);
  });

  it("con dos filas solo se ve una barra: la de la fila bajo el cursor", async () => {
    await columnsPage("dos filas", TWO, undefined, ["en medio", [["abajo"], ["otra"]], "final"]);
    await openBar(1);
    await glide(await centerOf(paragraph("abajo"), "abajo")); await sleep(500);
    const r = await p.eval<{ bars: number; gap: number }>("({ bars: __c.bars().length, gap: document.querySelectorAll('.bn-editor .vn-columns')[1].getBoundingClientRect().top - __c.bar()?.getBoundingClientRect().bottom })");
    expect(r.bars).toBe(1);
    expect(Math.abs(r.gap)).toBeLessThanOrEqual(8);
  });

  it("el selector decide sobre qué columna actúan el ancho y el menú, y la marca; pasar por encima no la cambia", async () => {
    await columnsPage("selector", THREE, [50, 25, 25]);
    await openBar(1);
    await glide(await centerOf(paragraph("tres"), "tres")); await sleep(400);
    expect({ picked: await picked(), field: await field(1) }).toEqual({ picked: 1, field: "50" });
    await press("3");
    expect({ picked: await picked(), field: await field(3) }).toEqual({ picked: 3, field: "25" });
    expect(await p.eval<boolean[]>("__c.marked()"), "con el puntero en la barra se ve cuál es").toEqual([false, false, true]);
    await press(...LEFT(3));
    expect(await content()).toEqual([["paragraph:uno"], ["paragraph:tres"], ["paragraph:dos"]]);
  });
});

describe("RF-63: proporciones", () => {
  it.each([["33 / 67", [33.33, 66.67]], ["67 / 33", [66.67, 33.33]], ["25 / 75", [25, 75]], ["75 / 25", [75, 25]], ["50 / 50", [50, 50]]])("dos columnas: «%s»", async (label, widths) => {
    await columnsPage(`proporción ${label}`, TWO, [40, 60]);
    await act([RATIO, label]);
    await expectWidths(widths, 0.3);
    await expectStatus(`Proporción ${label}`);
  });

  it.each([["33 / 33 / 33", [33.33, 33.33, 33.33]], ["50 / 25 / 25", [50, 25, 25]], ["25 / 50 / 25", [25, 50, 25]], ["25 / 25 / 50", [25, 25, 50]]])("tres columnas: «%s»", async (label, widths) => {
    await columnsPage(`proporción ${label}`, THREE, [40, 30, 30]);
    await act([RATIO, label]);
    await expectWidths(widths, 0.3);
  });

  it.each([[TWO, [42, 58], "42 / 58"], [THREE, [40, 35, 25], "40 / 35 / 25"]])("el botón dice los números reales y el menú los añade si no son una proporción predefinida (%#)", async (columns, widths, label) => {
    await columnsPage(`números reales ${label}`, columns, widths);
    await act([`${RATIO}${label}`]);
    expect(await p.eval<string[]>("__c.menu()")).toEqual([label, ...RATIOS[widths.length]!]);
  });
});

describe("RF-64: porcentaje", () => {
  it("escribir el ancho de una columna deja el resto para la otra", async () => {
    await columnsPage("porcentaje", TWO);
    await typeWidth(1, "30");
    await expectWidths([30, 70], 0.5);
    await typeWidth(2, "42");
    await expectWidths([58, 42], 0.5);
  });

  it("con tres columnas la fila sigue sumando 100 % y nadie baja del mínimo", async () => {
    await columnsPage("porcentaje tres", THREE);
    await typeWidth(1, "60");
    await expectWidths([60, 20, 20], 0.3);
    await columnsPage("porcentaje reparto", THREE, [30, 50, 20]);
    await typeWidth(1, "44"); // el resto conserva su proporción (5 a 2)
    await expectWidths([44, 40, 16], 0.3);
  });

  it.each([["14", TWO, 85], ["86", TWO, 85], ["-20", TWO, 85], ["abc", TWO, 85], ["", TWO, 85], ["71", THREE, 70]] as const)("«%s» se rechaza con aviso y no cambia nada", async (value, columns, max) => {
    const widths = columns.length === 2 ? [40, 60] : [50, 25, 25];
    await columnsPage(`rechazo ${value || "vacío"} ${columns.length}`, columns as Item[][], widths);
    await typeWidth(1, value);
    const message = `Escribe un número entre ${MIN} y ${max}.`, label = q(WIDTH(1));
    expect(await p.eval<string>("__c.alert()")).toBe(message);
    expect(await p.eval<unknown>(`(() => { const e = __c.control(${label}); return { invalid: e.getAttribute('aria-invalid'), described: document.getElementById(e.getAttribute('aria-describedby'))?.textContent, focused: document.activeElement === e }; })()`)).toEqual({ invalid: "true", described: message, focused: true });
    await expectWidths(widths, 0.3);
    await tab();
    expect({ field: await field(1), alert: await p.eval<string>("__c.alert()") }, "al salir vuelve el valor anterior y el aviso sigue").toEqual({ field: `${widths[0]}`, alert: message });
    await press(RESET);
    expect(await p.eval<string>("__c.alert()"), "la siguiente acción quita el aviso").toBe("");
  });

  it("los límites exactos se aceptan", async () => {
    await columnsPage("límites", TWO);
    await typeWidth(1, "15");
    await expectWidths([15, 85], 0.3);
    await typeWidth(1, "85");
    await expectWidths([85, 15], 0.3);
    await columnsPage("límites tres", THREE, [50, 30, 20]);
    await typeWidth(1, "70");
    await expectWidths([70, 15, 15], 0.3);
  });

  it("salir del campo guarda; Esc devuelve el valor anterior y solo el siguiente Esc cierra", async () => {
    await columnsPage("salir del campo", TWO, [40, 60]);
    await fillWidth(1, "30"); await tab(); await sleep(300);
    await expectWidths([30, 70], 0.3);
    await fillWidth(1, "45"); await esc();
    expect({ field: await field(1), active: await active() }).toEqual({ field: "30", active: WIDTH(1) });
    await expectWidths([30, 70], 0.3);
    await esc();
    expect({ bar: await barShown(), active: await active() }).toEqual({ bar: false, active: "TEXTO" });
    await fillWidth(1, "25"); await clickText("final"); await sleep(300);
    await expectWidths([25, 75], 0.3);
  });

  it("escribir el número que ya se muestra no guarda nada: 33 no reemplaza a 33⅓", async () => {
    await columnsPage("mismo número", THREE);
    await typeWidth(1, "33");
    expect(await saved()).toEqual([null, null, null]);
  });
});

it("RF-67: restablecer deja las columnas a partes iguales", async () => {
  await columnsPage("restablecer", THREE, [60, 20, 20]);
  await act([RESET]);
  await expectWidths([33.33, 33.33, 33.33], 0.3);
  await expectStatus("Columnas en partes iguales");
  expect(await disabled([RESET]), "ya son iguales").toBe(true);
});

/** Contenido variado: lo que se mueve de columna tiene que ser lo mismo, con sus ids, y en orden. */
const RICH: Item[][] = [["uno"], ["dos", { type: "heading", attrs: { level: 2 }, text: "título" }, { type: "codeBlock", attrs: { language: "python", file: "a.py" }, text: "print(1)" }], ["tres"]];

describe("RF-68: agregar y quitar", () => {
  it("agregar pasa de 2 a 3 a partes iguales, con el cursor en la nueva; con 3 ya no se puede", async () => {
    await columnsPage("agregar", TWO, [30, 70]);
    const before = await content(true);
    expect(await disabled([MORE(1), REMOVE_MIN]), "con 2 columnas no se puede quitar").toBe(true);
    await act([ADD]);
    await expectWidths([33.33, 33.33, 33.33], 0.3);
    await expectStatus("Columna 3 agregada");
    expect(await content(true)).toEqual([...before, []]);
    await p.typeText("nueva");
    expect((await content())[2]).toEqual(["paragraph:nueva"]);
    expect(await disabled([ADD_MAX]), "con 3 columnas no se puede agregar").toBe(true);
  });

  it("quitar una columna vacía no deja un párrafo en blanco en la vecina", async () => {
    await columnsPage("quitar vacía", TWO);
    const lines = await p.eval<number>("__c.lines()");
    await act([ADD]);
    expect(await p.eval<number>("__c.lines()")).toBe(lines + 1);
    await press(...REMOVE(3));
    await expectWidths([50, 50], 0.3);
    expect(await p.eval<number>("__c.lines()")).toBe(lines);
  });

  it.each([1, 2, 3])("quitar la columna %i conserva su contenido, en orden, en la vecina y reparte por igual", async (n) => {
    await columnsPage(`quitar ${n}`, RICH, [50, 25, 25]);
    const [a, b, c] = await content(true);
    await act(REMOVE(n), n);
    await expectWidths([50, 50], 0.3);
    // Al final de la de su izquierda; si era la primera, al inicio de la siguiente.
    expect(await content(true)).toEqual(n === 3 ? [a, [...b!, ...c!]] : [[...a!, ...b!], c]);
    await expectStatus(`Columna ${n} quitada. Su contenido pasó a la columna vecina.`);
  });

  it("si una columna desaparece al vaciarla desde el editor, las que quedan se reparten por igual", async () => {
    await columnsPage("vaciar", THREE, [50, 25, 25]);
    await p.eval("(() => { const e = document.querySelector('.bn-editor').editor, v = e.view; let from, to; v.state.doc.descendants((n, pos) => { if (n.type.name === 'column' && n.textContent === 'dos') { from = pos; to = pos + n.nodeSize; } }); v.dispatch(v.state.tr.delete(from, to)); })()");
    await sleep(500);
    expect(await content()).toEqual([["paragraph:uno"], ["paragraph:tres"]]);
    await expectWidths([50, 50], 0.5);
  });
});

describe("RF-69: cambiar el orden", () => {
  it("mover a la derecha y a la izquierda lleva la columna con su contenido", async () => {
    await columnsPage("orden", RICH);
    const [a, b, c] = await content(true);
    await act(RIGHT(1), 1);
    expect(await content(true)).toEqual([b, a, c]);
    await act(LEFT(3), 3);
    expect(await content(true)).toEqual([b, c, a]);
    await expectWidths([33.33, 33.33, 33.33], 0.5);
  });

  it("cada columna se lleva su ancho y la elegida sigue siendo la misma en su nueva posición", async () => {
    await columnsPage("orden anchos", THREE, [50, 30, 20]);
    await openBar(1);
    const before = await caret();
    await press(...RIGHT(1));
    await expectWidths([30, 50, 20], 0.3);
    await expectStatus("Columna movida a la posición 2");
    expect({ picked: await picked(), field: await field(2) }).toEqual({ picked: 2, field: "50" });
    await press(...RIGHT(2));
    await expectWidths([30, 20, 50], 0.3);
    await esc();
    expect(await caret(), "Esc devuelve el cursor al texto donde estaba").toBe(before);
    await p.typeText("x");
    const at = Number(before.split("@")[1]);
    expect(await content(), "y se puede seguir escribiendo ahí").toEqual([["paragraph:dos"], ["paragraph:tres"], [`paragraph:${"uno".slice(0, at)}x${"uno".slice(at)}`]]);
  });

  it("en los extremos la acción está desactivada", async () => {
    await columnsPage("orden extremos", THREE);
    expect(await disabled(LEFT(1), 1)).toBe(true);
    expect(await disabled(RIGHT(3), 3)).toBe(true);
    expect(await disabled(LEFT(2), 2)).toBe(false);
    expect(await disabled(RIGHT(2), 2)).toBe(false);
  });
});

// ═════════════════════════ Deshacer
describe("un solo Ctrl+Z deshace cada acción", () => {
  const W3 = [50, 30, 20], W2 = [40, 60];
  it.each<[string, Item[][], number[], () => Promise<void>]>([
    ["arrastrar", RICH, W3, () => drag(0, 38, SHIFT)],
    ["una flecha", TWO, W2, async () => { await focusHandle(); await arrow("ArrowRight"); }],
    ["una proporción", TWO, W2, () => act([RATIO, "25 / 75"])],
    ["un porcentaje", TWO, W2, () => typeWidth(1, "30")],
    ["restablecer", RICH, W3, () => act([RESET])],
    ["agregar", TWO, W2, () => act([ADD])],
    ["quitar", RICH, W3, () => act(REMOVE(2), 2)],
    ["mover", RICH, W3, () => act(RIGHT(1), 1)],
  ])("%s", async (name, columns, widths, action) => {
    await columnsPage(`deshacer ${name}`, columns, widths);
    await clickText("final"); await p.typeText(" escrito"); await sleep(900); // un cambio anterior que no debe irse con la acción
    const before = await content(true);
    await action();
    await sleep(700);
    expect({ widths: await saved(), content: await content(true) }, "la acción no hizo nada").not.toEqual({ widths, content: before });
    await undo();
    expect(await content(true)).toEqual(before);
    await expectWidths(widths);
    expect(await p.eval<string>("__c.text()"), "se deshizo de más").toContain("final escrito");
  });
});

// ═════════════════════════ RF-70 y página bloqueada
it("RF-70: por debajo de 640 px se apila ignorando los anchos y al ensanchar los recupera", async () => {
  await columnsPage("apilar con anchos", THREE, [50, 30, 20]);
  await viewport(639);
  await expectStacked();
  const m = await measure();
  await glide({ x: m.row.left + 60, y: (m.top[1]! + m.bottom[1]!) / 2 });
  await sleep(500);
  expect((await handles()).filter((h) => h.shown), "apiladas no hay nada que redimensionar").toEqual([]);
  await openBar(2);
  const offered = await p.eval<boolean[]>(`${q([RATIO, RESET, WIDTH(2), ADD_MAX, MORE(2)])}.map((l) => !!__c.control(l))`);
  expect(offered, "la barra solo ofrece agregar, columna y «Más»").toEqual([false, false, false, true, true]);
  expect(await picked()).toBe(2);
  await viewport(900);
  await expectWidths([50, 30, 20]);
});

it("RF-70: a 640 px justos todavía no se apila, y la barra ofrece los anchos", async () => {
  await columnsPage("límite de apilado", TWO, [40, 60]);
  await viewport(640);
  await expectWidths([40, 60]);
  await openBar(1);
  expect(await p.eval<boolean>(`!!__c.control(${q(WIDTH(1))})`)).toBe(true);
});

it("§3: un encabezado al inicio de una columna sigue sin aire arriba", async () => {
  const heading = (text: string, attrs = {}) => ({ type: "heading", attrs: { level: 1, ...attrs }, text });
  await columnsPage("encabezados en columnas", [[heading("Primero"), heading("Segundo", { level: 2 })], ["párrafo"], [heading("Plegable", { level: 2, isToggleable: true })]], [40, 30, 30]);
  const top = (text: string) => p.eval<number>(`(() => { const e = ${paragraph(text)}; return e.getBoundingClientRect().top - e.closest('${COLUMN}').getBoundingClientRect().top; })()`);
  const plain = await top("párrafo");
  expect(await top("Primero")).toBeLessThanOrEqual(plain + 1);
  expect(await top("Plegable")).toBeLessThanOrEqual(plain + 1);
  expect(await p.eval<number>(`${paragraph("Segundo")}.getBoundingClientRect().top - ${paragraph("Primero")}.getBoundingClientRect().bottom`), "el que no es primero sí lleva aire").toBeGreaterThan(8);
});

it("página bloqueada: se ven los anchos, sin tirador ni barra", async () => {
  await columnsPage("bloqueada", THREE, [50, 30, 20]);
  await sleep(800);
  await p.click('[aria-label="Opciones de la página"]');
  await sleep(700);
  await p.eval("[...document.querySelectorAll('label')].find((l) => l.textContent.trim() === 'Bloquear página').click()");
  await p.waitFor("document.querySelector('.bn-editor').getAttribute('contenteditable') === 'false'", 5000);
  await idle();
  await sleep(500);
  const before = await content(true), m = await measure(), gap = { x: (m.right[0]! + m.left[1]!) / 2, y: (m.row.top + m.row.bottom) / 2 };
  await glide(gap);
  await sleep(600);
  expect((await handles()).filter((h) => h.shown || h.tabIndex >= 0), "no hay tirador, ni con el ratón ni con el teclado").toEqual([]);
  await pointer("mousePressed", gap); await glide({ x: gap.x - 120, y: gap.y }, { down: true, steps: 8 }); await pointer("mouseReleased", at);
  await clickAt(await centerOf(paragraph("dos"), "dos"));
  await sleep(500);
  expect(await barShown()).toBe(false);
  expect(await content(true)).toEqual(before);
  await expectWidths([50, 30, 20]);
});
