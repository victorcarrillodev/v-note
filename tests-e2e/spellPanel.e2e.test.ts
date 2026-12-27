// Spec 018 §1 en navegador real: animación y sitio del SidePanel (RF-10, RF-112), foco y Escape en todos sus usos (RF-6),
// «Cambiar todas» (RF-9), teclado del campo (RF-7/8) y alcances del diccionario tras recargar (RF-2/3/4/5/16/17).
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { clickButton, clickTab, ensureSpace, goToSpellError, newPage, openFromTree, setValue, startWeb, type Web } from "./webHarness";

let web: Web;
let p: Awaited<ReturnType<Web["open"]>>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const EDITOR = ".bn-editor";
const PANEL = "document.querySelector('[data-side-panel]')";
const FIELD = `document.getElementById([...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'Cambiar por')?.htmlFor)`;
const button = (name: string) => `[...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(name)} || b.getAttribute('aria-label') === ${JSON.stringify(name)})`;
const inEditor = () => p.eval<boolean>(`document.querySelector('${EDITOR}').contains(document.activeElement)`);
const text = () => p.eval<string[]>(`[...document.querySelectorAll('${EDITOR} .bn-inline-content')].map(e => e.innerText.trim()).filter(Boolean)`);
const marks = () => p.eval<string[]>(`[...document.querySelectorAll('${EDITOR} .vn-misspelled, ${EDITOR} .vn-spell-doubt')].map(e => e.textContent)`);
const escape = async () => { await p.key("Escape", "Escape", 27); await sleep(350); };
const enter = async (modifiers = 0) => {
  await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r", modifiers });
  await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers });
};
/** Clic de ratón (mueve el foco como una persona), no `element.click()`. */
const press = async (expr: string) => {
  await p.waitFor(expr, 10000);
  await p.eval(`(() => { document.querySelector('[data-e2e-press]')?.removeAttribute('data-e2e-press'); const e = ${expr}; e.setAttribute('data-e2e-press', ''); e.scrollIntoView({ block: 'nearest' }); })()`);
  await sleep(100);
  await p.click("[data-e2e-press]");
};
const size = async (width: number, height = 900) => { await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(200); };
const right = (selector: string) => p.eval<number>(`Math.round(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().right)`);
/** Página nueva con esos párrafos; espera a que se subraye `word`. */
const page = async (title: string, lines: string[], word?: string) => {
  await newPage(p, title);
  await p.click(EDITOR);
  for (const [i, l] of lines.entries()) { if (i) { await enter(); await sleep(60); } await p.typeText(l); }
  if (word) await p.waitFor(`[...document.querySelectorAll('${EDITOR} .vn-misspelled')].some(e => e.textContent === ${JSON.stringify(word)})`, 30000);
};
const openReview = async () => { await press(button("Ortografía")); await p.waitFor(`${PANEL}?.dataset.state === 'open'`); await sleep(400); };
const addIn = async (word: string, scope: string) => {
  await goToSpellError(p, word);
  await press(button("Elegir dónde agregar"));
  await press(`[...document.querySelectorAll('[role=menuitem]')].find(e => e.innerText.trim() === ${JSON.stringify(scope)})`);
  await p.waitFor(`![...document.querySelectorAll('${EDITOR} .vn-misspelled')].some(e => e.textContent === ${JSON.stringify(word)})`, 5000);
};
/** Pestaña de una zona con desplazamiento: primero se trae a la vista. */
const tab = async (name: string) => {
  await p.eval(`[...document.querySelectorAll('[role=tab]')].find(t => t.innerText.trim() === ${JSON.stringify(name)}).scrollIntoView({ block: 'center' })`);
  await clickTab(p, name); await sleep(200);
};
/** Tras `action`, un fotograma tras otro: estado, borde izquierdo y opacidad del panel, y borde derecho del contenido. */
type Frame = { state: string | null; left: number; opacity: number; inert: boolean; content: number };
const film = (action: string, frames = 30) => p.eval<Frame[]>(`new Promise((done) => {
  const out = []; ${action};
  const shoot = () => { const e = ${PANEL}; const cs = e && getComputedStyle(e);
    out.push({ state: e ? e.dataset.state : null, left: e ? e.getBoundingClientRect().left : innerWidth, opacity: cs ? Number(cs.opacity) : 0, inert: !!e?.inert, content: document.querySelector('#contenido').getBoundingClientRect().right });
    out.length < ${frames} ? requestAnimationFrame(shoot) : done(out); };
  requestAnimationFrame(shoot); })`);
const closePanel = `document.querySelector('[data-side-panel] > div button').click()`; // el de la cabecera: su nombre cambia según el panel

beforeAll(async () => { web = await startWeb(4245, 9445); p = await web.open(); await ensureSpace(p); }, 180000);
beforeEach(async () => {
  await size(1440);
  if (await p.eval(`${PANEL}?.dataset.state === 'open'`)) await p.eval(closePanel);
  if (await p.eval("!!document.querySelector('[data-drawer]')")) await escape(); // una prueba que falló pudo dejar Ajustes abiertos
  await sleep(300);
});
afterAll(async () => { await web?.closeAll(); web?.stop(); });

describe("RF-10: el panel entra y sale deslizándose", () => {
  it("al abrir se desliza y aparece; al cerrar sigue dibujado, inerte, hasta terminar", async () => {
    await page("Animación", ["Hola cassa mundo."], "cassa");
    const entry = await film(`${button("Ortografía")}.click()`);
    const moving = entry.filter((f) => f.left > 1061 && f.left < 1439);
    expect(moving.length).toBeGreaterThan(3);
    expect(moving.every((f) => f.opacity < 1)).toBe(true);
    expect(entry.at(-1)).toMatchObject({ state: "open", left: 1060, opacity: 1, inert: false });
    const exit = await film(closePanel);
    const leaving = exit.filter((f) => f.state === "closed");
    expect(leaving.length).toBeGreaterThan(3);
    expect(leaving.every((f) => f.inert)).toBe(true);
    expect(leaving.some((f) => f.left > 1061 && f.left < 1439)).toBe(true);
    expect(exit.at(-1)!.state).toBeNull();
  }, 60000);

  it("con «reducir movimiento» abre y cierra sin recorrido, y se desmonta", async () => {
    await p.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    try {
      const entry = await film(`${button("Ortografía")}.click()`, 10);
      expect(entry.filter((f) => f.left > 1061 && f.left < 1439)).toEqual([]);
      expect(entry.at(-1)!.state).toBe("open");
      expect((await film(closePanel, 10)).at(-1)!.state).toBeNull();
    } finally { await p.send("Emulation.setEmulatedMedia", { features: [] }); }
  }, 60000);
});

describe("RF-112: la página se hace a un lado", () => {
  it("en ventana ancha la cabecera y el contenido terminan donde empieza el panel, y al cerrar vuelven", async () => {
    for (const width of [1440, 1280]) {
      await size(width);
      await openReview();
      expect([await right("#contenido"), await right("header")]).toEqual([width - 380, width - 380]);
      await p.eval(closePanel); await sleep(300);
      expect(await right("#contenido")).toBe(width);
    }
  }, 60000);

  it("en ventana estrecha el panel va encima", async () => {
    await size(1279);
    await openReview();
    expect(await right("#contenido")).toBe(1279);
    expect(await p.eval<number>(`${PANEL}.getBoundingClientRect().left`)).toBe(899);
  }, 60000);

  it("el error señalado queda a la vista aunque el texto se recoloque", async () => {
    await page("Larga", [...Array.from({ length: 30 }, () => "Hoy escribo un texto largo sobre las redes de computadoras y los sistemas que uso."), "Aquí vive una cassa grande."], "cassa");
    await p.eval(`(() => { const e = document.querySelector('${EDITOR} .bn-inline-content'); const s = getSelection(); s.collapse(e.firstChild, 0); document.querySelector('#contenido').scrollTop = 0; })()`);
    await openReview();
    expect(await p.eval<boolean>(`(() => { const a = document.querySelector('.vn-spell-active').getBoundingClientRect(), m = document.querySelector('#contenido').getBoundingClientRect(); return a.top >= m.top && a.bottom <= m.bottom; })()`)).toBe(true);
  }, 60000);

  it("el botón flotante «Comentarios» también deja sitio: el panel no lo tapa", async () => {
    await openReview();
    expect(await p.eval<boolean>(`(() => { const b = document.querySelector('button[aria-label="Comentarios"]'); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`)).toBe(true);
  }, 60000);

  it("el contenido se mueve con la misma animación que el panel, no de golpe", async () => {
    // Se mide lo que se ve moverse (el primer párrafo), sea cual sea la técnica: ancho, desplazamiento…
    const left = `document.querySelector('${EDITOR} .bn-inline-content').getBoundingClientRect().left`;
    const lefts = await p.eval<number[]>(`new Promise((done) => { const out = [${left}]; ${button("Ortografía")}.click(); const f = () => { out.push(${left}); out.length < 25 ? requestAnimationFrame(f) : done(out); }; requestAnimationFrame(f); })`);
    const [from, to] = [lefts[0]!, lefts.at(-1)!];
    expect(from).toBeGreaterThan(to);
    expect(lefts.filter((x) => x < from - 1 && x > to + 1).length).toBeGreaterThan(2);
  }, 60000);
});

describe("RF-6: foco y Escape", () => {
  it("abierto con F7 desde el editor: Esc en el campo vuelve al editor sin cerrar, y cerrar deja el foco en el editor", async () => {
    await page("Foco", ["Hola cassa mundo."], "cassa");
    await p.key("F7", "F7", 118); await sleep(400);
    expect(await p.eval<boolean>(`document.activeElement === ${FIELD}`)).toBe(true);
    await escape();
    expect([await inEditor(), await p.eval(`${PANEL}?.dataset.state`)]).toEqual([true, "open"]);
    await p.key("F7", "F7", 118); await sleep(300);
    await press(`document.querySelector('[data-side-panel] button[aria-label="Cerrar"]')`); await sleep(300);
    expect([await inEditor(), await p.eval(`${PANEL} === null`)]).toEqual([true, true]);
  }, 60000);

  it("abierto con el botón «Ortografía»: al cerrar con Esc desde el editor, el foco sigue en el editor", async () => {
    await openReview();
    await escape();
    expect(await inEditor()).toBe(true);
    await escape();
    expect(await p.eval(`${PANEL} === null`)).toBe(true);
    expect(await inEditor()).toBe(true);
  }, 60000);

  it("abierto desde «Opciones de la página», el campo conserva el foco", async () => {
    await press("document.querySelector('[data-page-options-trigger]')"); await sleep(400);
    await press(button("Revisar la ortografía de la página"));
    await p.waitFor(`${PANEL}?.dataset.state === 'open'`); await sleep(900); // más que la salida del cajón de opciones
    expect(await p.eval<boolean>(`document.activeElement === ${FIELD}`)).toBe(true);
  }, 60000);

  it("Esc con el menú de alcances abierto cierra solo el menú", async () => {
    await openReview();
    await press(button("Elegir dónde agregar"));
    await p.waitFor("!!document.querySelector('[role=menu]')");
    await escape();
    expect([await p.eval("!!document.querySelector('[role=menu]')"), await p.eval(`${PANEL}?.dataset.state`)]).toEqual([false, "open"]);
  }, 60000);
});

describe("RF-6 y RF-10 en los demás SidePanel", () => {
  it.each(["X", "Esc"])("revisión de todo el espacio: abierta desde el panel de la página, al cerrar con %s el foco vuelve al editor", async (how) => {
    await openReview();
    await press(button("Revisar todo el espacio")); await p.waitFor("document.querySelector(\"section[aria-label='Revisión de todo el espacio']\")"); await sleep(700);
    if (how === "X") await press("document.querySelector('[data-side-panel][data-state=open] button[aria-label=\"Cerrar\"]')"); else await escape();
    await p.waitFor(`${PANEL} === null`, 3000); await sleep(200);
    expect([await inEditor(), await p.eval("document.activeElement.tagName")]).toEqual([true, "DIV"]);
  }, 60000);

  it("revisión de todo el espacio: «Abrir» lleva a la página y el foco queda en su área, no perdido", async () => {
    await page("Por abrir", ["Hola cassa mundo."], "cassa"); await sleep(1500); // el texto indexado se guarda con retraso
    await openReview();
    await press(button("Revisar todo el espacio")); await sleep(700);
    const open = `[...document.querySelectorAll("section[aria-label='Revisión de todo el espacio'] strong")].find(e => e.innerText === 'Animación')?.parentElement.querySelector('button')`;
    await p.waitFor(open, 30000); // revisa todas las páginas creadas hasta aquí: el mismo margen que spellcheck.e2e
    await press(open);
    await p.waitFor(`${PANEL} === null && document.querySelector('[aria-label="Título de la página"]')?.value === 'Animación'`, 5000); await sleep(500);
    expect(await p.eval("document.querySelector('#contenido').contains(document.activeElement)")).toBe(true);
    await p.key("Tab", "Tab", 9);
    expect(await p.eval("[document.activeElement !== document.body, document.querySelector('#contenido').hasAttribute('tabindex')]")).toEqual([true, false]);
  }, 60000);

  it("versiones de la página: cerrar con la X devuelve el foco al botón de opciones", async () => {
    await press("document.querySelector('[data-page-options-trigger]')"); await sleep(400);
    await press(button("Versiones"));
    await p.waitFor(`${PANEL}?.dataset.state === 'open'`); await sleep(700);
    await press("document.querySelector('[data-side-panel] > div button')");
    await p.waitFor(`${PANEL} === null`, 3000); await sleep(200);
    expect(await p.eval("document.activeElement.hasAttribute('data-page-options-trigger')")).toBe(true);
  }, 60000);

  it("versiones de la página: abre, y un solo Esc lo cierra", async () => {
    await press("document.querySelector('[data-page-options-trigger]')"); await sleep(400);
    await press(button("Versiones"));
    await p.waitFor(`${PANEL}?.dataset.state === 'open'`); await sleep(700);
    expect(await right("#contenido")).toBe(1060);
    await escape();
    expect(await p.eval(`${PANEL} === null`)).toBe(true);
  }, 60000);

  it("gráfica: Esc en una lista abierta no cierra el panel; el siguiente sí y el foco vuelve al editor", async () => {
    await page("Con gráfica", [""]);
    await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: "/", text: "/" }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "/" });
    await sleep(400); await p.typeText("barras"); await sleep(500); await enter();
    await p.waitFor("document.querySelector('[data-chart-block]')", 15000); await sleep(500);
    if (await p.eval(`!!${PANEL}`)) { await p.eval(closePanel); await sleep(300); }
    const edit = `[...document.querySelectorAll('[data-chart-block] [role=toolbar] button')].at(-1)`;
    await press(edit); await p.waitFor(`${PANEL}?.dataset.state === 'open'`); await sleep(400);
    await tab("Estilo");
    await press(`document.querySelector('[data-side-panel] [role=combobox]')`);
    await p.waitFor("!!document.querySelector('[role=menuitemradio]')");
    await escape();
    expect([await p.eval("!!document.querySelector('[role=menuitemradio]')"), await p.eval(`${PANEL}?.dataset.state`)]).toEqual([false, "open"]);
    const exit = await film(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`);
    expect(exit.some((f) => f.state === "closed")).toBe(true);
    expect(exit.at(-1)!.state).toBeNull();
    expect(await inEditor()).toBe(true); // el bloque vive dentro del editor: un clic en él deja ahí el foco
  }, 90000);

  it("línea de tiempo: el detalle conserva su contenido al salir y devuelve el foco a la barra", async () => {
    await clickButton(p, "Nueva base de datos"); await p.waitFor(button("Nueva fila"), 15000);
    await clickButton(p, "Nueva fila"); await p.waitFor("document.querySelector('[role=row][aria-label]')");
    await clickButton(p, "Nueva propiedad");
    const form = (control: string) => `[...document.querySelectorAll('label')].find(l => l.innerText.trim().startsWith('Tipo de propiedad'))?.parentElement.querySelector('${control}')`;
    await p.waitFor(form("input"));
    for (const [control, value] of [["input", "Fecha"], ["[role=combobox]", "date"]]) {
      await p.eval(`${form(control!)}.setAttribute('data-e2e-prop', '${value}')`);
      await setValue(p, `[data-e2e-prop=${value}]`, value!);
    }
    await clickButton(p, "Añadir propiedad");
    await p.waitFor("document.querySelector('input[aria-label^=\"Fecha de inicio\"]')");
    await setValue(p, 'input[aria-label^="Fecha de inicio"]', "2026-03-10"); await sleep(500);
    await setValue(p, '[role=combobox][aria-label="Tipo de vista nueva"]', "timeline");
    await clickButton(p, "Nueva vista");
    const bar = `document.querySelector('button.vn-grab')`;
    await press(bar); await p.waitFor(`${PANEL}?.dataset.state === 'open'`); await sleep(400);
    expect(await p.eval<string>(`${PANEL}.innerText`)).toContain("2026-03-10");
    await p.eval(closePanel);
    expect(await p.eval<string>(`${PANEL}?.innerText ?? ''`)).toContain("2026-03-10");
    await p.waitFor(`${PANEL} === null`, 2000);
    expect(await p.eval<boolean>(`document.activeElement === ${bar}`)).toBe(true);
  }, 90000);
});

describe("RF-7, RF-8 y RF-9: «Cambiar por» y «Cambiar todas»", () => {
  it("las flechas copian sugerencias, un clic solo rellena, Ctrl+Enter cambia todas las apariciones de la página y Ctrl+Z las devuelve", async () => {
    await page("Todas", ["Una cassa aquí.", "Otra cassa y otra cassa más.", "* la cassa en una lista"], "cassa");
    await p.waitFor(`[...document.querySelectorAll('${EDITOR} .vn-misspelled')].filter(e => e.textContent === 'cassa').length === 4`, 15000);
    const before = await text();
    await openReview(); await goToSpellError(p, "cassa");
    await p.waitFor(`${FIELD}.value === 'casa'`, 10000);
    await p.eval(`${FIELD}.focus()`);
    await p.key("ArrowDown", "ArrowDown", 40);
    const second = await p.eval<string>(`${FIELD}.value`);
    expect(second).not.toBe("casa");
    await p.key("ArrowUp", "ArrowUp", 38);
    expect(await p.eval<string>(`${FIELD}.value`)).toBe("casa");
    await press(button(`Usar «${second}»`));
    expect([await p.eval(`${FIELD}.value`), await text()]).toEqual([second, before]);
    await p.eval(`${FIELD}.select()`); await p.typeText("casita");
    await enter(2); await sleep(500);
    expect((await text()).join("\n")).toBe(before.join("\n").replaceAll("cassa", "casita"));
    expect(await marks()).toEqual([]);
    await p.click(`${EDITOR} .bn-inline-content`); await p.key("z", "KeyZ", 90, 2); await sleep(400);
    expect(await text()).toEqual(before);
  }, 90000);
});

describe("RF-9: «Cambiar todas» con el diccionario real", () => {
  it("cambia las apariciones señaladas sin distinguir mayúsculas y conserva la forma de cada una, no toca las siglas y un solo Ctrl+Z las devuelve", async () => {
    const line = "Cassa grande y otra cassa. La CASSA y la IA siguen aquí.";
    await page("Mayúsculas", [line], "Cassa");
    await openReview(); await goToSpellError(p, "cassa");
    await p.waitFor(`${FIELD}.value === 'casa'`, 10000);
    await press(button("Cambiar todas")); await sleep(500);
    expect(await text()).toEqual(["Casa grande y otra casa. La CASSA y la IA siguen aquí."]);
    await p.click(`${EDITOR} .bn-inline-content`); await p.key("z", "KeyZ", 90, 2); await sleep(400);
    expect(await text()).toEqual([line]);
  }, 60000);
});

describe("RF-1: la revisión del espacio sigue lo que se corrige", () => {
  const SPACE = "document.querySelector(\"section[aria-label='Revisión de todo el espacio']\")";
  const listed = (title: string) => `[...(${SPACE}?.querySelectorAll('strong') ?? [])].some(e => e.innerText === ${JSON.stringify(title)})`;

  it("con la revisión abierta, corregir desde el menú de la palabra actualiza la lista sola y sin vaciarla", async () => {
    await page("Desde el menú", ["Hola cassa mundo."], "cassa");
    await openReview(); await press(button("Revisar todo el espacio"));
    await p.waitFor(listed("Desde el menú"), 30000);
    await p.eval(`(() => { window.__emptied = false; new MutationObserver(() => { if (!${listed("Animación")}) window.__emptied = true; }).observe(${SPACE}, { childList: true, subtree: true }); })()`);
    const at = await p.eval<{ x: number; y: number }>(`(() => { const r = document.querySelector('${EDITOR} .vn-misspelled').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await p.mouse("mouseMoved", at.x, at.y); await p.mouse("mousePressed", at.x, at.y); await p.mouse("mouseReleased", at.x, at.y); await sleep(200);
    await p.key(".", "Period", 190, 2);
    const option = `[...document.querySelectorAll('[role=menu][aria-label^="Corrector ortográfico:"] button')].find(b => b.innerText.trim() === 'casa')`;
    await p.waitFor(option, 5000); await p.eval(`${option}.click()`);
    await p.waitFor(`document.querySelector('${EDITOR}').innerText.includes('Hola casa mundo')`, 5000);
    await p.waitFor(`!${listed("Desde el menú")}`, 10000);
    expect([await p.eval(listed("Animación")), await p.eval("window.__emptied")]).toEqual([true, false]);
  }, 60000);

  it("tras «Cambiar», la página corregida deja de contarse sin cerrar y volver a abrir la revisión", async () => {
    await page("Ya corregida", ["Hola cassa mundo."], "cassa"); await sleep(1500); // el texto indexado se guarda con retraso
    await openReview(); await goToSpellError(p, "cassa");
    await p.waitFor(`${FIELD}.value === 'casa'`, 10000);
    await clickButton(p, "Cambiar");
    await p.waitFor(`document.querySelector('${EDITOR}').innerText.includes('Hola casa mundo')`, 5000);
    await press(button("Revisar todo el espacio"));
    await p.waitFor(listed("Animación"), 30000); // la lista ya cargó
    await p.waitFor(`!${listed("Ya corregida")}`, 5000);
  }, 60000);
});

describe("RF-12 y RF-14: la tarjeta y el aviso de inglés", () => {
  it("la tarjeta va de la palabra a las acciones, con «Cambiar» como única acción destacada; el inglés permitido va plegado y su aviso ocupa una línea", async () => {
    await page("Tarjeta", ["Hoy tengo una meeting con mi manager sobre la cassa."], "cassa");
    await openReview(); await goToSpellError(p, "cassa");
    await p.waitFor(`${FIELD}.value === 'casa'`, 10000);
    const top = (expr: string) => p.eval<number>(`Math.round(${expr}.getBoundingClientRect().top)`);
    const card = (selector: string) => `document.querySelector('[data-side-panel] ${selector}')`;
    const tops = [await top(card("strong")), await top(card("mark")), await top(card("[role=group]")), await top(FIELD), await top(button("Cambiar")), await top(button("Ignorar"))];
    expect(tops).toEqual([...new Set(tops)].sort((a, b) => a - b));
    expect([await top(button("Cambiar todas")), await top(button("Ignorar todas en la página"))]).toEqual([tops[4], tops[5]]);
    expect(await top(button("Agregar al diccionario"))).toBeGreaterThanOrEqual(tops[5]!);
    const color = (name: string) => p.eval<string>(`getComputedStyle(${button(name)}).backgroundColor`);
    const primary = await color("Cambiar");
    for (const name of ["Cambiar todas", "Ignorar", "Ignorar todas en la página", "Agregar al diccionario"]) expect(await color(name)).not.toBe(primary);

    const summary = `[...document.querySelectorAll('[data-side-panel] summary')].find(e => e.innerText.includes('Posible inglés (2)'))`;
    expect(await p.eval(`${summary}.parentElement.open`)).toBe(false);
    await press(summary); await sleep(400);
    expect(await p.eval<number>(`(() => { const r = document.createRange(); r.selectNodeContents([...document.querySelectorAll('[data-side-panel] p')].find(e => e.innerText.startsWith('Reconocidas en inglés'))); return new Set([...r.getClientRects()].map(q => Math.round(q.top))).size; })()`)).toBe(1);
  }, 60000);
});

describe("RF-11: transiciones dentro del panel", () => {
  it("al pasar de un error a otro la tarjeta aparece con transición y «Cambiar por» no se mueve", async () => {
    await page("Transición", ["Hoy veo la cassa azul.", "Hoy veo la messa azul."], "messa");
    await openReview(); await goToSpellError(p, "cassa"); await sleep(600);
    type Shot = { word: string; opacity: number; top: number };
    const shots = await p.eval<Shot[]>(`new Promise((done) => { const out = [];
      const shot = () => { const c = document.querySelector('[data-side-panel] [data-fade-in]');
        out.push({ word: c.querySelector('strong').innerText, opacity: Number(getComputedStyle(c).opacity), top: ${FIELD}.getBoundingClientRect().top }); };
      shot(); ${button("Siguiente error")}.click();
      const f = () => { shot(); out.length < 60 ? requestAnimationFrame(f) : done(out); }; requestAnimationFrame(f); })`);
    const next = shots.filter((s) => s.word === "messa");
    expect(next.filter((s) => s.opacity > 0 && s.opacity < 1).length).toBeGreaterThan(2);
    expect(next.at(-1)).toMatchObject({ opacity: 1 });
    expect(new Set(shots.map((s) => s.top)).size).toBe(1);
  }, 60000);
});

describe("RF-2, 3, 4, 5, 16 y 17: alcances del diccionario", () => {
  const DICT = `document.querySelector('section[aria-label="Diccionario personal"]')`;
  const tabs = () => p.eval<string[]>(`[...${DICT}.querySelectorAll('[role=tab]')].map(e => e.innerText.trim())`);
  const words = () => p.eval<string[]>(`[...${DICT}.querySelectorAll('li > span:first-child')].map(e => e.innerText.trim())`);
  const settle = () => sleep(1800);

  it("cada palabra vale donde se agregó, también tras recargar; se mueve y se quita desde Ajustes sin tocar los otros alcances", async () => {
    const line = "Hola zurblo, trampelo y grimosa.";
    await page("Origen", [line], "zurblo");
    await openReview();
    await addIn("zurblo", "Esta página"); await addIn("trampelo", "Este espacio"); await addIn("grimosa", "Global");
    expect(await marks()).toEqual([]);
    await p.eval(closePanel); await sleep(1500);
    await p.reload(); await p.waitFor("document.querySelector('aside nav')", 20000);
    await openFromTree(p, "Origen"); await settle();
    expect(await marks()).toEqual([]);
    await page("Destino", [line], "zurblo"); await settle();
    expect(await marks()).toEqual(["zurblo"]); // solo la de la otra página

    await press(button("Ajustes")); await p.waitFor(DICT); await sleep(400);
    expect(await tabs()).toEqual(["Página (0)", "Espacio (1)", "Global (1)"]);
    await tab("Espacio (1)");
    expect(await words()).toEqual(["trampelo"]);
    await press(button("Mover «trampelo»"));
    await press(`[...document.querySelectorAll('[role=menuitem]')].find(e => e.innerText.trim() === 'Mover a: Esta página')`); await sleep(600);
    expect(await tabs()).toEqual(["Página (1)", "Espacio (0)", "Global (1)"]);
    await tab("Global (1)");
    await press(button("Quitar «grimosa»")); await sleep(600);
    expect(await tabs()).toEqual(["Página (1)", "Espacio (0)", "Global (0)"]);
    await escape(); await settle();
    expect(await marks()).toEqual(["zurblo", "grimosa"]); // quitar surte efecto al instante
    await sleep(1000);
    await p.reload(); await p.waitFor("document.querySelector('aside nav')", 20000);
    await openFromTree(p, "Destino"); await settle();
    expect(await marks()).toEqual(["zurblo", "grimosa"]);
    await openFromTree(p, "Origen"); await settle();
    expect(await marks()).toEqual(["trampelo", "grimosa"]);
  }, 150000);

  it("en dos alcances a la vez, quitarla de uno no la quita del otro", async () => {
    await page("Doble", ["Hola plimbero aquí."], "plimbero");
    await openReview(); await addIn("plimbero", "Esta página");
    await p.eval(closePanel); await sleep(300);
    await page("Doble dos", ["Hola plimbero aquí."], "plimbero");
    await openReview(); await addIn("plimbero", "Este espacio");
    await p.eval(closePanel); await sleep(300);
    await openFromTree(p, "Doble"); await press(button("Ajustes")); await p.waitFor(DICT); await sleep(400);
    await tab((await tabs()).find((t) => t.startsWith("Espacio"))!);
    await press(button("Quitar «plimbero»")); await sleep(400);
    await escape(); await settle();
    expect(await marks()).toEqual([]);
    await openFromTree(p, "Doble dos"); await settle();
    expect(await marks()).toEqual(["plimbero"]);
  }, 120000);

  it("«Ignorar todas en la página» es temporal y se deshace; no entra al diccionario", async () => {
    await page("Ignorar", ["Un frondelo y otro frondelo."], "frondelo");
    await openReview(); await goToSpellError(p, "frondelo");
    await press(button("Ignorar todas en la página")); await sleep(800);
    expect(await marks()).toEqual([]);
    await press(button("Deshacer")); await settle();
    expect(await marks()).toEqual(["frondelo", "frondelo"]);
    await press(button("Ignorar todas en la página")); await sleep(1500);
    await p.reload(); await p.waitFor("document.querySelector('aside nav')", 20000);
    await openFromTree(p, "Ignorar"); await settle();
    expect(await marks()).toEqual(["frondelo", "frondelo"]);
  }, 120000);
});
