// 018 §4 T-049 (app de escritorio real, WebKitGTK): menú de «Ejecutar», vista de archivo completo y descarga.
// El fallo original del menú (RF-37) no se reprodujo en Chrome: aquí se comprueba en el motor del escritorio, con clics reales de WebDriver.
import { afterAll, beforeAll, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as wd from "./webdriver";
import { editorEl, ensureWorkspace, isolatedEnv, launch, newPage } from "./helpers";
const { click, find, findX, run, sleep, stopApp, type } = wd;
const [ENTER, ESC, DOWN, CTRL, SHIFT, RELEASE] = [0xe007, 0xe00c, 0xe015, 0xe009, 0xe008, 0xe000].map((c) => String.fromCharCode(c)) as [string, string, string, string, string, string];

const env = isolatedEnv(), root = dirname(env.VNOTE_DATA_DIR), downloads = join(root, "descargas"), config = join(root, "xdg-config");
beforeAll(async () => {
  mkdirSync(downloads);
  mkdirSync(config);
  writeFileSync(join(config, "user-dirs.dirs"), `XDG_DOWNLOAD_DIR="${downloads}"\n`); // las descargas de la prueba no van a la carpeta de la persona
  await launch({ ...env, XDG_CONFIG_HOME: config });
  await ensureWorkspace();
}, 120_000);
afterAll(() => stopApp());

const until = async (script: string, ms = 30_000) => {
  for (const t0 = Date.now(); !(await run<boolean>(`return !!(${script})`)); await sleep(200)) if (Date.now() - t0 > ms) throw new Error(`Tiempo agotado: ${script}`);
};
const active = () => run<Record<string, string>>("return document.activeElement").then((e) => Object.values(e)[0]!);
const key = async (k: string) => { await type(await active(), k); await sleep(300); };
const texts = () => run<string[]>("return [...document.querySelectorAll('.bn-editor [data-code-content]')].map((e) => e.textContent)");
/** Botón o control con ese nombre accesible dentro del bloque `n` (desde 0). */
const inBlock = (n: number, name: string) => findX(`(//*[contains(@class,"bn-editor")]//*[@data-code-block])[${n + 1}]//button[normalize-space(.)="${name}" or @aria-label="${name}"]`);
const item = (name: string) => findX(`//*[@role="menuitem"][starts-with(normalize-space(.), "${name}")]`);
const letters = async (n: number, ms = 30_000) => {
  const output = `document.querySelectorAll('.bn-editor [data-code-block]')[${n}].querySelector('[data-run-output]')`;
  await until(output, ms);
  const found = await run<string>(`return ${output}.innerText`);
  await run("document.querySelectorAll('[data-run-output] button').forEach((b) => b.click())");
  await sleep(200);
  return found.split("\n").map((l) => l.trim()).filter((l) => /^[ABZ]$/.test(l));
};
async function codePage(title: string, parts: string[], file: string, language: string) {
  await newPage(title);
  await click(await editorEl());
  for (const [i, text] of parts.entries()) {
    const e = await editorEl();
    if (i > 0) { await type(e, SHIFT + ENTER + RELEASE); await sleep(400); }
    await type(e, "/"); await sleep(500); await type(e, "código"); await sleep(800); await type(e, ENTER); await sleep(1200);
    await type(e, text); await sleep(300);
  }
  await run("const [file, language] = arguments; const { view } = document.querySelector('.bn-editor').editor; const tr = view.state.tr; view.state.doc.descendants((node, pos) => { if (node.type.name === 'codeBlock') tr.setNodeMarkup(pos, undefined, { ...node.attrs, file, language }); }); view.dispatch(tr);", [file, language]);
  await sleep(500);
  expect(await texts()).toEqual(parts);
}

it.each([
  ["JavaScript", "main.js", "javascript", ["console.log('A')", "console.log('B')"]],
  ["Python", "main.py", "python", ["print('A')", "print('B')"]],
])("%s: la flecha de «Ejecutar» abre con clic y ejecuta lo elegido; el clic principal, el archivo", async (name, file, language, parts) => {
  await codePage(`menu ${name}`, parts, file, language);
  await click(await find(".bn-editor [data-code-content]")); // con el cursor en el editor, que es donde se sospechaba el fallo
  await click(await inBlock(1, "Opciones de ejecución")); await click(await item("Ejecutar este fragmento"));
  expect(await letters(1, 180_000)).toEqual(["B"]);
  await click(await inBlock(0, "Opciones de ejecución")); await click(await item("Ejecutar archivo completo"));
  expect(await letters(0)).toEqual(["A", "B"]);
  await click(await inBlock(1, "Ejecutar"));
  expect(await letters(1)).toEqual(["A", "B"]);
  // con teclado
  await run("document.querySelectorAll('.bn-editor [data-code-block]')[1].querySelector('[aria-label=\"Opciones de ejecución\"]').focus()");
  await key(ENTER);
  await until("document.querySelector('[role=menuitem]')");
  for (let i = 0; i < 3 && !(await run<string>("return document.activeElement.textContent")).startsWith("Ejecutar este fragmento"); i++) await key(DOWN);
  await key(ENTER);
  expect(await letters(1)).toEqual(["B"]);
  // independiente
  await click(await inBlock(1, `Archivo del bloque: ${file} · 2/2`)); await click(await findX('//*[@role="menuitemradio"][starts-with(normalize-space(.), "Independiente")]'));
  await sleep(400);
  await click(await inBlock(1, "Ejecutar"));
  expect(await letters(1)).toEqual(["B"]);
  expect(await texts()).toEqual(parts);
}, 400_000);

it("vista completa: editar, ejecutar sin aplicar, Esc aplica y un Ctrl+Z lo deshace", async () => {
  const parts = ["console.log('A')", "console.log('B')"];
  await codePage("vista", parts, "main.js", "javascript");
  await click(await inBlock(1, "Abrir archivo completo"));
  await until("document.querySelector('[role=dialog] [role=textbox]') === document.activeElement");
  const box = await run<{ w: number; h: number; W: number; H: number }>("const r = document.querySelector('[role=dialog]').getBoundingClientRect(); return { w: r.width, h: r.height, W: innerWidth, H: innerHeight }");
  expect([box.w, box.h]).toEqual([box.W, box.H]);
  await key("console.log('Z');");
  await key(ENTER);
  const dialogRun = '//*[@role="dialog"]//*[@role="toolbar"]//button[normalize-space(.)="Ejecutar"]';
  await click(await findX(dialogRun));
  await until("document.querySelector('[role=dialog] [data-run-output]')");
  expect((await run<string>("return document.querySelector('[role=dialog] [data-run-output]').innerText")).split("\n").map((l) => l.trim()).filter((l) => /^[ABZ]$/.test(l))).toEqual(["A", "Z", "B"]);
  expect(await texts()).toEqual(parts); // la página no cambia hasta cerrar
  await click(await find("[role=dialog] [role=textbox]"));
  await key(ESC);
  await until("!document.querySelector('[role=dialog]')");
  expect(await texts()).toEqual([parts[0], `console.log('Z');\n${parts[1]}`]);
  await click(await find(".bn-editor [data-code-content]"));
  await type(await editorEl(), `${CTRL}z${RELEASE}`);
  await sleep(600);
  expect(await texts()).toEqual(parts);
}, 180_000);

it("«Descargar archivo» guarda el archivo completo", async () => {
  await codePage("descarga", ["console.log('A')", "console.log('B')"], "bajar.js", "javascript");
  await click(await inBlock(0, "Opciones de ejecución")); await click(await item("Descargar archivo"));
  const path = join(downloads, "bajar.js");
  for (let i = 0; i < 50 && !existsSync(path); i++) await sleep(200);
  expect(existsSync(path), "no se guardó ningún archivo").toBe(true);
  expect(readFileSync(path, "utf8")).toBe("console.log('A')\nconsole.log('B')");
}, 120_000);
