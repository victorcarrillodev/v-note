// 018 §4 T-042 (e2e real en Chrome): menú de flecha de «Ejecutar» en bloques de un archivo (RF-37/38).
// Ratón y teclado reales, controles por rol y nombre accesible; se comprueba qué se ejecutó por su salida.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { startWeb, ensureSpace, newPage, type Web } from "./webHarness";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let web: Web;
let p: Awaited<ReturnType<Web["open"]>>;
beforeAll(async () => { web = await startWeb(4263, 9463); p = await web.open(); await ensureSpace(p); }, 240_000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
beforeEach(() => { p.errors.length = 0; });

const RUN = "Ejecutar", ARROW = "Opciones de ejecución";
const FILE = "Ejecutar archivo completo", FRAGMENT = "Ejecutar este fragmento", DOWNLOAD = "Descargar archivo";

/** Expresión con los elementos de ese rol y nombre accesible, dentro del bloque `n` si se da. */
const all = (role: string, name: string, n?: number) =>
  `[...(${n === undefined ? "document" : `document.querySelectorAll('[data-code-block]')[${n}]`}).querySelectorAll(${JSON.stringify(role === "button" ? "button" : `[role=${role}]`)})].filter((e) => (e.getAttribute('aria-label') ?? e.textContent).trim() === ${JSON.stringify(name)})`;
const count = (role: string, name: string, n?: number) => p.eval<number>(`${all(role, name, n)}.length`);
/** Clic real de ratón en el centro; exige que ese punto pertenezca al elemento (nada lo tapa). */
async function press(expr: string) {
  await p.waitFor(`(${expr})[0]`, 5000);
  await p.eval(`(${expr})[0].scrollIntoView({ block: 'nearest' })`);
  await sleep(200);
  const at = await p.eval<{ x: number; y: number; free: boolean }>(`(() => { const e = (${expr})[0], r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, free: e.contains(document.elementFromPoint(x, y)) }; })()`);
  expect(at.free, `otro elemento tapa ${expr}`).toBe(true);
  await p.mouse("mouseMoved", at.x, at.y); await p.mouse("mousePressed", at.x, at.y); await p.mouse("mouseReleased", at.x, at.y);
  await sleep(300);
}
const focusCode = (n: number) => press(`[document.querySelectorAll('[data-code-content]')[${n}]]`);
const texts = () => p.eval<string[]>("[...document.querySelectorAll('[data-code-content]')].map((e) => e.textContent)");
const output = (n: number) => p.eval<string>(`document.querySelectorAll('[data-code-block]')[${n}].querySelector('[data-run-output]')?.innerText ?? ''`);
const waitOutput = async (n: number) => { await p.waitFor(`document.querySelectorAll('[data-code-block]')[${n}].querySelector('[data-run-output]')`, 30_000); return output(n); };
const clearOutputs = async () => { await p.eval("document.querySelectorAll('[data-run-output] button').forEach((b) => b.click())"); await sleep(150); };
const choose = async (n: number, option: string) => { await press(all("button", ARROW, n)); await press(all("menuitem", option)); };

/** Página con un bloque de código por texto. El archivo y el lenguaje se fijan en el documento: así la prueba no depende de cómo se elige el archivo (RF-39 lo rediseña). */
async function codePage(title: string, parts: string[], language = "javascript") {
  await newPage(p, title);
  await p.click(".bn-editor");
  for (const [i, text] of parts.entries()) {
    if (i > 0) { await p.key("Enter", "Enter", 13, 8); await sleep(400); } // Shift+Enter sale del bloque
    await p.typeText("/"); await sleep(300); await p.typeText("Código"); await sleep(600); await p.key("Enter", "Enter", 13); await sleep(900);
    if (text) await p.typeText(text);
    await sleep(200);
  }
  await p.eval(`(() => { const { view } = document.querySelector('.bn-editor').editor; const tr = view.state.tr; view.state.doc.descendants((node, pos) => { if (node.type.name === 'codeBlock') tr.setNodeMarkup(pos, undefined, { ...node.attrs, file: 'main', language: ${JSON.stringify(language)} }); }); view.dispatch(tr); })()`);
  await sleep(500);
  expect(await texts()).toEqual(parts);
}

describe("RF-37/38: el menú de «Ejecutar» abre y ejecuta lo elegido", () => {
  // Cada fragmento imprime su letra: la salida distingue «archivo completo» de «este fragmento».
  it.each([
    [["console.log('A')"], ["A"]],
    [["console.log('A')", "console.log('B')"], ["A", "B"]],
    [["console.log('A')", "console.log('B')", "console.log('C')"], ["A", "B", "C"]],
  ])("con ratón: %j", async (parts, letters) => {
    await codePage(`menu ${parts.length}`, parts);
    for (const n of parts.keys()) {
      await focusCode(n); // con el foco en el editor
      await choose(n, FILE);
      expect((await waitOutput(n)).split("\n").filter((l) => /^[ABC]$/.test(l))).toEqual(letters);
      await clearOutputs();
      await p.click('[aria-label="Título de la página"]'); // sin el foco en el editor
      await choose(n, FRAGMENT);
      expect((await waitOutput(n)).split("\n").filter((l) => /^[ABC]$/.test(l))).toEqual([letters[n]]);
      await clearOutputs();
    }
    await press(all("button", RUN, parts.length - 1)); // clic principal: el archivo completo
    expect((await waitOutput(parts.length - 1)).split("\n").filter((l) => /^[ABC]$/.test(l))).toEqual(letters);
    expect(await texts()).toEqual(parts);
    expect(p.errors).toEqual([]);
  }, 180_000);

  it("con teclado: Enter, Espacio y flecha abren sin escribir en el código", async () => {
    const parts = ["console.log('A')", "console.log('B')"];
    await codePage("menu teclado", parts);
    for (const [key, code, vk, text] of [["Enter", "Enter", 13, "\r"], [" ", "Space", 32, " "], ["ArrowDown", "ArrowDown", 40, undefined]] as const) {
      await focusCode(1);
      await p.eval(`${all("button", ARROW, 1)}[0].focus()`);
      await p.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
      await p.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
      await p.waitFor(`${all("menuitem", FRAGMENT)}.length === 1`, 3000);
      for (let i = 0; i < 4 && !(await p.eval<boolean>(`document.activeElement === ${all("menuitem", FRAGMENT)}[0]`)); i++) { await p.key("ArrowDown", "ArrowDown", 40); await sleep(100); }
      await p.key("Enter", "Enter", 13);
      expect((await waitOutput(1)).split("\n").filter((l) => /^[AB]$/.test(l)), `tecla ${code}`).toEqual(["B"]);
      expect(await texts()).toEqual(parts);
      await clearOutputs();
    }
  }, 120_000);

  it("ejecutar un fragmento vacío responde (aviso, salida u opción deshabilitada), no se queda callado", async () => {
    await codePage("menu vacio", ["", "console.log('B')"]);
    await sleep(2500); // que termine el guardado: su texto también cambia la página
    await press(all("button", ARROW, 0));
    if (await p.eval<boolean>(`${all("menuitem", FRAGMENT)}[0].getAttribute('aria-disabled') === 'true'`)) { await p.key("Escape", "Escape", 27); return; }
    await p.eval("window.__said = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.textContent?.trim() && !x.closest?.('[role=menu], [role=tooltip], [data-radix-popper-content-wrapper]')) window.__said.push(x.textContent); }))).observe(document.body, { childList: true, subtree: true })");
    await press(all("menuitem", FRAGMENT));
    await sleep(1500);
    expect(await p.eval<string[]>("window.__said"), "nada cambió en pantalla tras elegir la opción").not.toEqual([]);
  }, 90_000);

  it("al ejecutar desde el menú el foco sigue en el bloque, no se pierde en la página", async () => {
    await codePage("menu foco", ["console.log('A')"]);
    // Varias veces: cuando la ejecución dura pocos milisegundos el foco se pierde solo en algunas.
    const kept: boolean[] = [];
    for (let i = 0; i < 8; i++) {
      await clearOutputs();
      await choose(0, FILE);
      await waitOutput(0);
      await sleep(400);
      kept.push(await p.eval<boolean>("!!document.activeElement?.closest('[data-code-block], .bn-editor')"));
    }
    expect(kept).toEqual(Array(8).fill(true));
  }, 90_000);

  it("un archivo en un lenguaje que no se ejecuta también ofrece «Descargar archivo»", async () => {
    await codePage("menu texto", ["hola", "mundo"], "text");
    await p.eval("window.__files = []; { const make = URL.createObjectURL; URL.createObjectURL = (b) => { void b.text().then((t) => window.__files.push(t)); return make(b); }; }");
    // Vale cualquier menú del bloque: sin ejecución posible, la opción puede no estar en la flecha.
    const menus = "[...document.querySelectorAll('[data-code-block]')[0].querySelectorAll('button[aria-haspopup=menu]')]";
    for (let i = 0, total = await p.eval<number>(`${menus}.length`); i < total && !(await count("menuitem", DOWNLOAD)); i++) {
      await p.key("Escape", "Escape", 27); await sleep(300);
      await press(`[${menus}[${i}]]`);
    }
    expect(await count("menuitem", DOWNLOAD), "ningún menú del bloque ofrece la descarga").toBe(1);
    await press(all("menuitem", DOWNLOAD));
    await p.waitFor("window.__files.length === 1", 5000);
    expect(await p.eval<string>("window.__files[0]")).toBe("hola\nmundo");
  }, 90_000);
});

describe("Página bloqueada", () => {
  it("el menú ejecuta, pero el selector de lenguaje no cambia el bloque", async () => {
    await codePage("menu bloqueada", ["console.log('A')"]);
    await press(all("button", "Opciones de la página"));
    await sleep(700);
    await p.eval("[...document.querySelectorAll('label')].find((l) => l.textContent.trim() === 'Bloquear página').click()");
    await p.waitFor("document.querySelector('.bn-editor').getAttribute('contenteditable') === 'false'", 5000);
    await p.click('[aria-label="Título de la página"]'); // un clic fuera cierra el panel
    await sleep(1000);
    await choose(0, FILE);
    expect(await waitOutput(0)).toContain("A");

    const language = () => p.eval<string>("(() => { let l; document.querySelector('.bn-editor').editor.state.doc.descendants((n) => { if (n.type.name === 'codeBlock') l = n.attrs.language; }); return l; })()");
    expect(await language()).toBe("javascript");
    if (await count("combobox", "Lenguaje del bloque", 0)) { // con la página bloqueada puede no haber selector
      await press(all("combobox", "Lenguaje del bloque", 0));
      if (await count("menuitemradio", "JSON")) await press(all("menuitemradio", "JSON"));
      await sleep(500);
    }
    expect(await language()).toBe("javascript");
  }, 120_000);
});
