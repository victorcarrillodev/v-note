// Spec 018 §3 Encabezados: alineación del asa y del «+», espaciado, menús, desplegables, robustez, escala y cambio de tipo, medidos en Chrome real.
// Con E2E_MEASURES=1 imprime las tablas de medidas de cada prueba.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { startWeb, ensureSpace, newPage, type Web } from "./webHarness";
import type { Page } from "./cdp";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const q = (s: string) => JSON.stringify(s);
const LEVELS = [1, 2, 3, 4, 5, 6];
const TOGGLES = [1, 2, 3]; // el esquema solo ofrece «Encabezado Plegable» 1 a 3
const log = (title: string, rows: unknown) => { if (process.env.E2E_MEASURES) { console.log(title); console.table(rows); } };

let web: Web, p: Page;
beforeAll(async () => {
  web = await startWeb(4253, 9453);
  p = await web.open();
  await ensureSpace(p);
  await p.eval(IN_PAGE);
}, 180000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Side = { block: string; lines: number; handle: number; plus: number; arrow: number | null; range: number };
type Gap = { block: string; type: string; level: number; up: number; down: number | null; height: number; left: number; fontSize: number; lineHeight: number };
type Frame = { t: number; type: string; height: number; fontSize: string; fontWeight: string; padding: string; caret: string | null; prev: boolean };

/** Medidas dentro de la página. La línea de texto es la caja de línea (`line-height`) de `.bn-inline-content`, no la caja del glifo. */
const IN_PAGE = `(() => {
  const n = (v) => +v.toFixed(2), mid = (r) => (r.top + r.bottom) / 2;
  const blocks = () => [...document.querySelectorAll('.bn-editor .bn-block-content')].filter((b) => b.querySelector('.bn-inline-content'));
  const text = (b) => b.innerText.replace(/\\s+/g, ' ').trim();
  const inline = (b) => b.querySelector('.bn-inline-content');
  const lh = (b) => parseFloat(getComputedStyle(inline(b)).lineHeight);
  const first = (b) => inline(b).getBoundingClientRect().top + lh(b) / 2;
  const glyph = (b) => { const r = document.createRange(); r.selectNodeContents(inline(b)); const c = [...r.getClientRects()].find((x) => x.width > 0); return c ? mid(c) : null; };
  const find = (t) => blocks().find((b) => text(b).startsWith(t));
  const outer = (b) => b.closest('.bn-block-outer');
  const current = () => { const a = getSelection().anchorNode; return outer((a.nodeType === 1 ? a : a.parentElement).closest('.bn-block-outer').querySelector('.bn-block-content')).dataset.id; };
  const side = (b) => {
    const menu = document.querySelector('.bn-side-menu'), handle = menu?.querySelector('[draggable=true]');
    if (!handle) return null;
    const plus = [...menu.querySelectorAll('button')].find((x) => !x.contains(handle) && !handle.contains(x));
    const arrow = outer(b).querySelector('.bn-toggle-button'), y = first(b);
    return { block: text(b).slice(0, 14), lines: Math.round(inline(b).getBoundingClientRect().height / lh(b)), handle: n(mid(handle.getBoundingClientRect()) - y), plus: n(mid(plus.getBoundingClientRect()) - y),
      arrow: arrow && n(mid(arrow.getBoundingClientRect()) - y), range: n((glyph(b) ?? y) - y) };
  };
  const gaps = () => blocks().map((b, i, all) => { const r = inline(b).getBoundingClientRect(), s = getComputedStyle(inline(b));
    return { block: text(b).slice(0, 14), type: b.dataset.contentType, level: b.dataset.contentType === 'heading' ? Number(b.dataset.level ?? 1) : 0,
      up: n(r.top - (i ? inline(all[i - 1]).getBoundingClientRect().bottom : document.querySelector('.bn-editor').getBoundingClientRect().top)),
      down: all[i + 1] ? n(inline(all[i + 1]).getBoundingClientRect().top - r.bottom) : null,
      height: n(b.getBoundingClientRect().height), left: n(r.left), fontSize: parseFloat(s.fontSize), lineHeight: parseFloat(s.lineHeight) }; });
  // Graba el bloque en cada fotograma: lo que se lee en requestAnimationFrame es lo que se pinta en ese fotograma.
  const record = (id) => { const frames = [], transitions = new Set(); let on = true;
    const run = (e) => { if (e.target.closest?.('.bn-block-outer')?.dataset.id === id) transitions.add(e.propertyName + (e.pseudoElement ?? '')); };
    document.addEventListener('transitionrun', run, true);
    const tick = () => { const o = document.querySelector('.bn-block-outer[data-id="' + id + '"]'), b = o?.querySelector('.bn-block-content');
      if (b) { const s = getSelection(), box = b.getBoundingClientRect(); let caret = null;
        if (s.rangeCount && o.contains(s.focusNode)) { const g = document.createRange(); g.setStart(s.focusNode, s.focusOffset); const c = g.getClientRects()[0]; if (c) caret = [Math.round(c.left - box.left), Math.round(c.height)].join(' x '); }
        frames.push({ t: Math.round(performance.now()), type: b.dataset.contentType + (b.dataset.contentType === 'heading' ? b.dataset.level ?? 1 : ''), height: n(box.height), fontSize: getComputedStyle(inline(b)).fontSize, fontWeight: getComputedStyle(inline(b)).fontWeight, padding: getComputedStyle(b).paddingTop, caret, prev: o.hasAttribute('data-prev-type') }); }
      if (on) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    window.__h.stop = () => { on = false; document.removeEventListener('transitionrun', run, true); return { frames, transitions: [...transitions] }; };
  };
  window.__h = { find, side, gaps, record, current, first };
})()`;

/** Escribe tecla a tecla (los atajos de Markdown y el menú «/» solo responden a teclas). */
async function type(text: string) {
  for (const ch of text) {
    await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch });
    await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
  }
}
const enter = () => p.key("Enter", "Enter", 13);
const heading = async (level: number, text: string) => { await type("#".repeat(level) + " "); await type(text); await enter(); };
async function blank(title: string) {
  await newPage(p, title);
  await p.eval("document.querySelector('.bn-editor').focus()");
}
const block = (text: string) => `__h.find(${q(text)})`;
const item = (text: string) => `[...document.querySelectorAll('[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox]')].find((b) => b.innerText.trim() === ${q(text)})`;
const slashItem = (text: string) => `[...document.querySelectorAll('.bn-suggestion-menu [role=option], .bn-suggestion-menu-item')].find((b) => b.innerText.split('\\n')[0].trim() === ${q(text)})`;
const rect = (expr: string) => p.eval<Rect>(`(() => { const { left, top, right, bottom, width, height } = (${expr}).getBoundingClientRect(); return { left, top, right, bottom, width, height }; })()`);
/** Clic real (ratón) en el elemento de `expr`, cuando ya está quieto. */
async function click(expr: string) {
  await p.waitFor(`!!(${expr})`, 8000);
  await sleep(250);
  const r = await rect(expr), x = r.left + r.width / 2, y = r.top + r.height / 2;
  await p.mouse("mouseMoved", x - 3, y);
  await p.mouse("mouseMoved", x, y);
  await p.mouse("mousePressed", x, y);
  await p.mouse("mouseReleased", x, y);
}
/** Pasa el ratón por la primera línea del bloque para que salgan el asa y el «+». */
async function hover(expr: string) {
  await p.eval(`(${expr}).scrollIntoView({ block: 'center' })`);
  await sleep(120);
  const r = await rect(`(${expr}).querySelector('.bn-inline-content')`), y = await p.eval<number>(`__h.first(${expr})`);
  for (const dx of [50, 20]) await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.left + dx, y, button: "none", buttons: 0 });
  await p.waitFor("!!document.querySelector('.bn-side-menu [draggable=true]')", 8000);
  await sleep(300);
}
async function sides(names: string[]): Promise<Side[]> {
  const out: Side[] = [];
  for (const name of names) { await hover(block(name)); out.push(await p.eval<Side>(`__h.side(${block(name)})`)); }
  return out;
}
const TOLERANCE = 1;
const offCenter = (rows: Side[]) => rows.filter((r) => Math.abs(r.handle) > TOLERANCE || Math.abs(r.plus) > TOLERANCE).map((r) => `${r.block}: asa ${r.handle} px, + ${r.plus} px`);
const gaps = () => p.eval<Gap[]>("__h.gaps()");
/** Lo que incumple RF-30 en una serie de encabezados ordenados de H1 a H6: más arriba que abajo, y arriba decreciente con el nivel. */
const badSpacing = (rows: Gap[]) => [
  ...rows.filter((r) => r.down === null || r.up <= r.down).map((r) => `${r.block}: arriba ${r.up} no supera abajo ${r.down}`),
  ...rows.slice(1).filter((r, i) => r.up > rows[i]!.up).map((r) => `${r.block}: arriba ${r.up} supera al nivel anterior`),
  ...(rows[0]!.up > rows.at(-1)!.up ? [] : [`${rows[0]!.block} no tiene más espacio arriba (${rows[0]!.up}) que ${rows.at(-1)!.block} (${rows.at(-1)!.up})`]),
];
const NAMES = LEVELS.map((n) => `Nivel ${n}`);

describe("encabezados H1 a H6 entre párrafos", () => {
  beforeAll(async () => {
    await blank("Niveles");
    await type("Antes"); await enter();
    for (const n of LEVELS) { await heading(n, `Nivel ${n}`); await type(`Debajo ${n}`); await enter(); }
    await heading(1, "Uno largo " + "texto ".repeat(14));
    await heading(3, "Tres largo " + "texto ".repeat(30));
    await sleep(400);
  }, 90000);

  it("control: el asa y el + se centran con un párrafo", async () => {
    const rows = await sides(["Antes"]);
    log("párrafo", rows);
    expect(offCenter(rows)).toEqual([]);
  });

  it("RF-29: el asa y el + se centran con la línea de cada nivel", async () => {
    const rows = await sides(NAMES);
    log("RF-29", rows);
    expect(offCenter(rows)).toEqual([]);
  });

  it("RF-29: con dos o más líneas se centran con la primera", async () => {
    const rows = await sides(["Uno largo", "Tres largo"]);
    log("RF-29, varias líneas", rows);
    expect(rows.every((r) => r.lines >= 2)).toBe(true);
    expect(offCenter(rows)).toEqual([]);
  });

  it("RF-34: conserva los tamaños de fuente actuales", async () => {
    const rows = await gaps();
    const body = rows.find((r) => r.block === "Antes")!.fontSize;
    expect(body).toBe(17);
    expect(NAMES.map((name) => +(rows.find((r) => r.block === name)!.fontSize / body).toFixed(2))).toEqual([3, 2, 1.3, 1, 0.9, 0.8]);
  });

  it("RF-30: más espacio arriba que abajo, creciente con el nivel", async () => {
    const rows = (await gaps()).filter((r) => NAMES.includes(r.block));
    log("RF-30", rows);
    expect(badSpacing(rows)).toEqual([]);
  });

  it("RF-30: la jerarquía se mantiene con «separación de bloques» en la página", async () => {
    for (const gap of ["compact", "normal", "relaxed"]) {
      await scope({ "--block-gap": `var(--page-gap-${gap})` }, true);
      const rows = (await gaps()).filter((r) => NAMES.includes(r.block));
      log(`RF-30, separación ${gap}`, rows);
      expect(badSpacing(rows), gap).toEqual([]);
    }
  });

  it("RF-30: enfocar y escribir en un encabezado con texto no mueve nada", async () => {
    await scope({});
    const snap = async () => (await gaps()).map((r) => [r.up, r.height]);
    const before = await snap();
    for (const name of NAMES) {
      await p.eval(`(${block(name)}).scrollIntoView({ block: 'center' })`);
      await click(`(${block(name)}).querySelector('.bn-inline-content')`);
      await p.key("End", "End", 35);
      await type("x");
      await sleep(100);
      expect(await p.eval<string>(`(${block(name)}).innerText.trim()`)).toBe(`${name}x`);
      expect(await snap(), name).toEqual(before);
      await p.key("Backspace", "Backspace", 8);
    }
  });
});

/** Variables que `PageStyleScope` pone en el contenedor para el estilo de la página (fuente, tamaño, separación). Se quitan las anteriores. */
async function scope(vars: Record<string, string>, gap = false) {
  await p.eval(`(() => { const s = document.querySelector('.page-scope'); for (const k of window.__vars ?? []) s.style.removeProperty(k); const v = ${JSON.stringify(vars)}; window.__vars = Object.keys(v); for (const k in v) s.style.setProperty(k, v[k]); s.toggleAttribute('data-block-gap', ${gap}); })()`);
  await p.eval("document.fonts.ready.then(() => 1)");
  await sleep(250);
}

describe("encabezados vacíos y seguidos", () => {
  it("RF-30: escribir la primera letra en un encabezado vacío no cambia su alto", async () => {
    const jumps: Record<string, number>[] = [];
    for (const n of LEVELS) {
      await blank(`Vacío ${n}`);
      await type("#".repeat(n) + " ");
      await sleep(500); // termina el cambio de tipo (RF-36 va aparte)
      const empty = (await gaps())[0]!.height;
      await type("x");
      await sleep(400);
      jumps.push({ level: n, empty, typed: (await gaps())[0]!.height });
    }
    log("RF-30, vacío y con una letra", jumps);
    expect(jumps.filter((j) => Math.abs(j.empty! - j.typed!) > 0.5).map((j) => `H${j.level}: ${j.empty} → ${j.typed} px`)).toEqual([]);
  }, 120000);

  it("RF-30: encabezados seguidos, el primero al inicio de la página", async () => {
    await blank("Seguidos");
    for (const n of LEVELS) await heading(n, `Nivel ${n}`);
    await type("Debajo");
    await sleep(400);
    const rows = await gaps();
    log("RF-30, seguidos", rows);
    // El espacio sobre cada encabezado lo decide su nivel, también detrás de otro encabezado (el primero de la página no compite).
    const after = rows.slice(1, 6);
    expect(after.slice(1).filter((r, i) => r.up > after[i]!.up).map((r) => r.block)).toEqual([]);
    expect(after[0]!.up).toBeGreaterThan(after.at(-1)!.up);
  }, 60000);
});

describe("aviso de bloque vacío junto a una imagen con texto alrededor", () => {
  type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string };
  const node = (content: Node, children: Node[] = []): Node => ({ type: "blockContainer", attrs: {}, content: [content, ...(children.length ? [{ type: "blockGroup", content: children }] : [])] });
  const text = (value: string): Node[] => [{ type: "text", text: value }];
  const image = node({ type: "image", attrs: { url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", name: "punto.png", previewWidth: 200, wrap: "left" } });
  const empty = { paragraph: { type: "paragraph" }, heading: { type: "heading", attrs: { level: 1 } } };
  const nested = (parent: Node) => (child: Node) => [node({ type: "paragraph", content: text("Previo") }), node(parent, [image, node(child)])];
  const fold = (level: number) => nested({ type: "heading", attrs: { level, isToggleable: true }, content: text("Pliega") });
  const cases: [string, Node[]][] = [
    ["H1 en la página", [image, node(empty.heading)]],
    ["párrafo en la página", [image, node(empty.paragraph)]],
    ...TOGGLES.map((n): [string, Node[]] => [`párrafo dentro de un encabezado plegable ${n}`, fold(n)(empty.paragraph)]),
    ["H1 dentro de un encabezado plegable 1", fold(1)(empty.heading)],
    ["párrafo dentro de una lista plegable", nested({ type: "toggleListItem", content: text("Pliega") })(empty.paragraph)],
  ];
  it.each(cases)("%s: a la altura del cursor", async (_name, blocks) => {
    await blank("Aviso");
    await p.eval(`(() => { const v = document.querySelector('.bn-editor').editor.view, s = v.state; v.dispatch(s.tr.replaceWith(0, s.doc.content.size, s.schema.nodeFromJSON({ type: 'blockGroup', content: ${JSON.stringify(blocks)} }))); })()`);
    await sleep(700);
    if (await p.eval<boolean>("!!document.querySelector('.bn-toggle-button[aria-expanded=false]')")) await click("document.querySelector('.bn-toggle-button')");
    await p.eval(`(() => { const v = document.querySelector('.bn-editor').editor.view; let at = -1; v.state.doc.descendants((n, pos) => { if (at < 0 && n.isTextblock && !n.content.size) at = pos + 1; }); v.focus(); const d = v.domAtPos(at), r = document.createRange(); r.setStart(d.node, d.offset); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); })()`);
    const target = "document.querySelector('.bn-editor [data-is-empty-and-focused]')";
    await p.waitFor(`!!${target}`);
    await sleep(300);
    const hint = await p.eval<{ content: string; position: string; off: number }>(`(() => { const b = ${target}, s = getComputedStyle(b, '::after'); return { content: s.content, position: s.position, off: +(b.getBoundingClientRect().top + parseFloat(s.top) - b.querySelector('.bn-inline-content').getBoundingClientRect().top).toFixed(2) }; })()`);
    expect(hint.content).not.toMatch(/^(none|normal|"")$/);
    expect(hint.position).toBe("absolute");
    expect(Math.abs(hint.off), `aviso a ${hint.off} px de la línea`).toBeLessThanOrEqual(TOLERANCE);
  }, 60000);
});

describe("menús anclados al bloque (RF-31)", () => {
  it("el menú «/» sale bajo la línea, alineado con la «/», y no se mueve al filtrar", async () => {
    const rows: Record<string, number>[] = [];
    for (const n of [0, ...LEVELS]) {
      await blank(`Barra ${n}`);
      if (n) await type("#".repeat(n) + " ");
      await type("Hola ");
      await sleep(300);
      const slash = await p.eval<number>("(() => { const g = getSelection().getRangeAt(0); return g.getClientRects()[0].left; })()");
      await type("/");
      await p.waitFor("!!document.querySelector('.bn-suggestion-menu')");
      await sleep(400);
      const menu = await rect("document.querySelector('.bn-suggestion-menu')"), line = await rect("document.querySelector('.bn-editor .bn-inline-content')");
      await type("enc");
      await sleep(400);
      const later = await rect("document.querySelector('.bn-suggestion-menu')");
      rows.push({ level: n, dx: +(menu.left - slash).toFixed(1), dy: +(menu.top - line.bottom).toFixed(1), moved: +Math.hypot(later.left - menu.left, later.top - menu.top).toFixed(1) });
      await p.key("Escape", "Escape", 27);
    }
    log("RF-31, menú «/»", rows);
    expect(rows.filter((r) => Math.abs(r.dx!) > 2 || r.dy! < 0 || r.dy! > 12 || r.moved! > 0)).toEqual([]);
  }, 120000);

  const NEAR = 8; // separación admitida entre el borde del menú y el de su disparador
  it("el selector de nivel de la barra de formato sale alineado con su botón", async () => {
    const rows: Record<string, string | number>[] = [];
    await blank("Selector");
    await type("Texto uno"); await enter();
    await heading(1, "Nivel 1"); await heading(3, "Nivel 3");
    for (const name of ["Texto uno", "Nivel 1", "Nivel 3"]) {
      await p.eval(`(() => { document.querySelector('.bn-editor').focus(); getSelection().selectAllChildren((${block(name)}).querySelector('.bn-inline-content')); })()`);
      const trigger = "document.querySelector('.bn-formatting-toolbar button')";
      await click(trigger);
      await p.waitFor(`!!(${item("Encabezado 1")})`);
      await sleep(400);
      const button = await rect(trigger), menu = await rect(`(${item("Encabezado 1")}).closest('[role=menu]')`);
      rows.push({ block: name, dx: +(menu.left - button.left).toFixed(1), dy: +(menu.top - button.bottom).toFixed(1) });
      await p.key("Escape", "Escape", 27);
      await sleep(300);
    }
    log("RF-31, selector de nivel", rows);
    expect(rows.filter((r) => Math.abs(Number(r.dx)) > NEAR || Number(r.dy) < 0 || Number(r.dy) > 12)).toEqual([]);
  }, 60000);

  it("el submenú «Convertir en» del asa empieza a la altura de su opción", async () => {
    const rows: Record<string, string | number>[] = [];
    await blank("Asa");
    await type("Texto uno"); await enter();
    await heading(1, "Nivel 1");
    for (const name of ["Texto uno", "Nivel 1"]) {
      await hover(block(name));
      await click("document.querySelector('.bn-side-menu [draggable=true]')");
      await click(item("Convertir en"));
      await p.waitFor(`!!(${item("Encabezado 1")})`);
      await sleep(400);
      const option = await rect(item("Convertir en")), menu = await rect(`(${item("Encabezado 1")}).closest('[role=menu]')`);
      expect(option.top + menu.height, "el submenú cabe hacia abajo").toBeLessThan(await p.eval<number>("innerHeight"));
      rows.push({ block: name, dx: +(menu.left - option.right).toFixed(1), dy: +(menu.top - option.top).toFixed(1) });
      await p.key("Escape", "Escape", 27); await p.key("Escape", "Escape", 27);
      await sleep(400);
    }
    log("RF-31, submenú del asa", rows);
    expect(rows.filter((r) => Math.abs(Number(r.dy)) > NEAR || Math.abs(Number(r.dx)) > NEAR)).toEqual([]);
  }, 60000);
});

describe("encabezados desplegables (RF-32)", () => {
  const FOLDS = TOGGLES.map((n) => `Pliega ${n}`);
  beforeAll(async () => {
    await blank("Desplegables");
    for (const n of TOGGLES) {
      await type(`Previo ${n}`); await enter();
      await type("/"); await sleep(300); await type(`plegable ${n}`);
      await click(slashItem(`Encabezado Plegable ${n}`));
      await sleep(400);
      await type(`Pliega ${n}`);
      await sleep(200);
      await click(`(${block(`Pliega ${n}`)}).closest('.bn-block-outer').querySelector('.bn-toggle-button')`);
      await click("document.querySelector('.bn-toggle-add-block-button')");
      await sleep(200);
      await type(`Hijo ${n}`); await enter();
      await p.key("Tab", "Tab", 9, 8); // Mayús+Tab: sale del desplegable
      await sleep(200);
    }
    await sleep(400);
  }, 90000);

  it("la flecha se centra con la primera línea", async () => {
    const rows = await sides(FOLDS);
    log("RF-32, flecha", rows);
    expect(rows.every((r) => r.arrow !== null)).toBe(true);
    expect(rows.filter((r) => Math.abs(r.arrow!) > TOLERANCE).map((r) => `${r.block}: flecha ${r.arrow} px`)).toEqual([]);
  });

  it("el asa y el + se centran con la primera línea", async () => {
    expect(offCenter(await sides(FOLDS))).toEqual([]);
  });

  it("mismo espaciado por nivel, y el contenido anidado queda a la altura del texto", async () => {
    const all = await gaps(), rows = all.filter((r) => FOLDS.includes(r.block));
    log("RF-32, espaciado", all);
    for (const n of TOGGLES) expect(Math.abs(all.find((r) => r.block === `Hijo ${n}`)!.left - all.find((r) => r.block === `Pliega ${n}`)!.left), `sangría ${n}`).toBeLessThanOrEqual(TOLERANCE);
    expect(badSpacing(rows)).toEqual([]);
  });

  it("el primero de la página y los mezclados con encabezados normales siguen la misma regla", async () => {
    const fold = async (n: number, name: string) => { await type("/"); await sleep(300); await type(`plegable ${n}`); await click(slashItem(`Encabezado Plegable ${n}`)); await sleep(400); await type(name); await enter(); };
    await blank("Mezclados");
    await fold(1, "Primero"); await fold(3, "Pliega tres"); await heading(2, "Normal dos"); await fold(2, "Pliega dos"); await heading(3, "Normal tres");
    await sleep(400);
    const all = await gaps(), arrows = await sides(["Primero", "Pliega tres", "Pliega dos"]);
    log("RF-32, mezclados", all);
    expect(arrows.filter((r) => Math.abs(r.arrow!) > TOLERANCE).map((r) => `${r.block}: flecha ${r.arrow} px`)).toEqual([]);
    expect(offCenter(arrows)).toEqual([]);
    // El primero no lleva aire arriba; detrás de otro encabezado solo cuenta el aire del segundo: 20, 24, 24 y 20 px, plegable o no.
    expect(all.slice(0, 5).map((r) => Math.round(r.up))).toEqual([0, 20, 24, 24, 20]);
  }, 60000);
});

describe("RF-33: la alineación aguanta fuente, tema, tamaño y zoom", () => {
  beforeAll(async () => {
    await blank("Matriz");
    await type("Antes"); await enter();
    for (const n of LEVELS) await heading(n, `Nivel ${n}`);
    await type("Final");
    await sleep(400);
  }, 60000);
  const zoom = async (steps: number) => {
    const { x, y } = await p.center(".bn-editor");
    for (let i = 0; i < Math.abs(steps); i++) await p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: steps > 0 ? -100 : 100, modifiers: 2 });
    await sleep(400);
  };
  const theme = (name: string) => p.eval(`document.documentElement.setAttribute('data-theme', ${q(name)})`);
  const font = (name: string) => `getComputedStyle(__h.find('Nivel 1').querySelector('.bn-inline-content')).fontFamily.includes(${q(name)})`;
  const body = (test: string) => `parseFloat(getComputedStyle(__h.find('Antes').querySelector('.bn-inline-content')).fontSize) ${test}`;
  const zoomed = (factor: string) => `document.querySelector('[data-testid=page-zoom]').style.getPropertyValue('--page-zoom') === ${q(factor)}`;
  /** [variante, aplicarla, quitarla, expresión que confirma que se aplicó] */
  const variants: [string, () => Promise<unknown>, () => Promise<unknown>, string?][] = [
    ["fuente Lora", () => scope({ "--font-headings": "var(--font-lora)" }), () => scope({}), font("Lora")],
    ["fuente Caveat", () => scope({ "--font-headings": "var(--font-caveat)" }), () => scope({}), font("Caveat")],
    ["fuente JetBrains Mono", () => scope({ "--font-headings": "var(--font-jetbrains-mono)" }), () => scope({}), font("JetBrains Mono")],
    ["tema oscuro", () => theme("dark"), () => theme("light")],
    ["texto pequeño", () => scope({ "--text-reading-size": "var(--page-text-small)", "--text-reading-line": "var(--page-leading-normal)" }), () => scope({}), body("< 17")],
    ["texto grande", () => scope({ "--text-reading-size": "var(--page-text-large)", "--text-reading-line": "var(--page-leading-normal)" }), () => scope({}), body("> 17")],
    ["densidad compacta", () => p.eval("document.documentElement.setAttribute('data-density', 'compact')"), () => p.eval("document.documentElement.removeAttribute('data-density')")],
    ["zoom 150 %", () => zoom(5), () => zoom(-5), zoomed("1.5")],
    ["zoom 60 %", () => zoom(-4), () => zoom(4), zoomed("0.6")],
  ];
  it.each(variants)("%s", async (name, apply, undo, applied) => {
    await apply();
    try {
      if (applied) expect(await p.eval<boolean>(applied), "la variante se aplicó").toBe(true);
      const rows = await sides(["Antes", ...NAMES]);
      log(`RF-33, ${name}`, rows);
      expect(offCenter(rows.slice(1))).toEqual([]); // el párrafo solo se mide: RF-29 trata de encabezados
    } finally { await undo(); }
  }, 60000);
});

describe("RF-36: el cambio de tipo se aplica en un solo fotograma", () => {
  const home = async () => { await p.key("Home", "Home", 36); await sleep(200); };
  const markdown = (keys: string) => async (text: string) => { if (text) await home(); return () => type(keys); };
  const slash = (target: string) => async () => { await type("/"); await sleep(500); await p.waitFor(`!!(${slashItem(target)})`); return () => click(slashItem(target)); };
  const bar = (target: string) => async () => {
    await p.key("Home", "Home", 36, 8); // Mayús+Inicio: selecciona la línea y sale la barra
    await click("document.querySelector('.bn-formatting-toolbar button')");
    await p.waitFor(`!!(${item(target)})`);
    return () => click(item(target));
  };
  const handle = (target: string) => async () => {
    await hover("[...document.querySelectorAll('.bn-editor .bn-block-content')][1]");
    await click("document.querySelector('.bn-side-menu [draggable=true]')");
    await click(item("Convertir en"));
    await p.waitFor(`!!(${item(target)})`);
    return () => click(item(target));
  };
  /** [vía, texto del bloque, tipo final, preparación (devuelve la acción que convierte), nivel de partida] */
  const cases: [string, string, string, (text: string) => Promise<() => Promise<unknown>>, number?][] = [
    ["Markdown «# » en un bloque vacío", "", "heading1", markdown("# ")],
    ["Markdown «# » en un bloque con texto", "Texto", "heading1", markdown("# ")],
    ["menú «/» en un bloque vacío", "", "heading1", slash("Encabezado 1")],
    ["barra de formato en un bloque con texto", "Texto", "heading1", bar("Encabezado 1")],
    ["«Convertir en» del asa en un bloque con texto", "Texto", "heading1", handle("Encabezado 1")],
    ["«Convertir en» del asa en un bloque vacío", "", "heading1", handle("Encabezado 1")],
    ["«Convertir en» del asa, H1 a H3", "Texto", "heading3", handle("Encabezado 3"), 1],
    ["«Convertir en» del asa, H1 a párrafo", "Texto", "paragraph", handle("Párrafo"), 1],
    ["Markdown «- » a lista", "Texto", "bulletListItem", markdown("- ")],
    ["Markdown «> » a cita", "Texto", "quote", markdown("> ")],
  ];
  it.each(cases)("%s", async (name, text, target, prepare, from) => {
    await blank("Cambio");
    await type("Arriba"); await enter();
    if (from) await type("#".repeat(from) + " ");
    if (text) await type(text);
    await sleep(500);
    const id = await p.eval<string>("__h.current()");
    const convert = await prepare(text);
    await p.eval(`__h.record(${q(id)})`);
    await sleep(100);
    await convert();
    await sleep(900);
    const { frames, transitions } = await p.eval<{ frames: Frame[]; transitions: string[] }>("__h.stop()");
    const after = frames.slice(frames.findIndex((f) => f.type === target));
    expect(after[0]?.type, "el bloque se convirtió").toBe(target);
    const same = (f: Frame) => { const e = frames.at(-1)!; return Math.abs(f.height - e.height) <= 0.5 && f.fontSize === e.fontSize && f.fontWeight === e.fontWeight && f.padding === e.padding && f.caret === e.caret; };
    const late = after.filter((f) => !same(f));
    log(`RF-36, ${name}: ${late.length} fotogramas distintos del final; transiciones: ${transitions.join(", ") || "ninguna"}`, [...late, after.at(-1)].map((f) => ({ ...f, t: f!.t - after[0]!.t })));
    expect(late.map((f) => `+${f.t - after[0]!.t} ms: alto ${f.height}, letra ${f.fontSize} (${f.fontWeight}), cursor ${f.caret}${f.prev ? ", data-prev-type" : ""}`)).toEqual([]);
    expect(transitions).toEqual([]);
  }, 60000);
});
