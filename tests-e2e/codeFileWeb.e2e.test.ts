import { it, expect, beforeAll, afterAll } from "vitest";
import { startWeb, ensureSpace, newPage, openFromTree, setValue, type Web } from "./webHarness";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let web: Web;
let page: Awaited<ReturnType<Web["open"]>>;
beforeAll(async () => { web = await startWeb(4299, 9499); }, 180000);
const STANDALONE = "[aria-label='Archivo del bloque: Independiente']";
/** Abre un menú de la cabecera y elige con clics reales la opción que empieza por `text`. */
const fromMenu = async (trigger: string, text: string) => {
  await page.click(`.bn-editor ${trigger}`); await sleep(300);
  await page.eval(`[...document.querySelectorAll('[role^=menuitem]')].find((m) => m.innerText.startsWith(${JSON.stringify(text)})).setAttribute('data-pick', '')`);
  await page.click("[data-pick]"); await sleep(400);
};
/** Crea un archivo para el primer bloque independiente. */
const newFile = async (name: string) => {
  await fromMenu(STANDALONE, "Nuevo archivo"); await page.typeText(name); await page.key("Enter", "Enter", 13); await sleep(400);
};
afterAll(async () => { await web?.closeAll(); web?.stop(); });
it("Tab completa la sugerencia del bloque de código", async () => {
  const p = page = await web.open();
  await ensureSpace(p);
  await newPage(p, "tab");
  await p.click(".bn-editor");
  await p.typeText("/"); await sleep(300); await p.typeText("Código"); await sleep(500); await p.key("Enter", "Enter", 13); await sleep(900);
  const code = () => p.eval<string>("document.querySelector('[data-code-content]').textContent");
  await p.typeText("const total = 1;"); await p.key("Enter", "Enter", 13); await sleep(200);
  await p.typeText("tot"); await sleep(600);
  expect(await p.eval<number>("document.querySelectorAll('.vn-code-complete').length")).toBe(1);
  await p.key("Tab", "Tab", 9); await sleep(400);
  expect(await code()).toBe("const total = 1;\ntotal");
  expect(p.errors).toEqual([]);
}, 150000);

it("dos bloques con el mismo archivo muestran n/total, heredan el lenguaje y numeran de corrido", async () => {
  const p = page;
  await newPage(p, "archivo");
  await p.click(".bn-editor");
  const insertCode = async () => { await p.typeText("/"); await sleep(300); await p.typeText("Código"); await sleep(500); await p.key("Enter", "Enter", 13); await sleep(900); };
  const pick = async (sel: string, value: string) => { await setValue(p, `.bn-editor ${sel}`, value); await sleep(500); };
  await insertCode(); await p.typeText("a = 1"); await p.key("Enter", "Enter", 13); await p.typeText("b = 2");
  await pick("[data-code-language]", "python");
  await newFile("main");
  await p.click(".bn-editor [data-code-content]"); await p.key("End", "End", 35, 2); await sleep(200);
  await p.key("Enter", "Enter", 13, 8); await sleep(400); // Shift+Enter sale del bloque
  await insertCode(); await p.typeText("print(a)");
  await fromMenu(STANDALONE, "main");
  expect(await p.eval<string>("[...document.querySelectorAll('[data-code-part]')].map((e) => e.textContent).join('|')")).toBe("main · 1/2|main · 2/2");
  expect(await p.eval<string>("document.querySelectorAll('[data-code-language]')[1].getAttribute('data-value')")).toBe("python");
  expect(await p.eval<string>("[...document.querySelectorAll('[data-code-gutter]')].map((e) => [...e.children].map((c) => c.textContent).join(',')).join('|')")).toBe("1,2|3");
  expect(p.errors).toEqual([]);
}, 150000);

it("«Ejecutar» corre el archivo completo (los dos fragmentos) en el Worker real", async () => {
  const p = page;
  await newPage(p, "ejecutar");
  await p.click(".bn-editor");
  const insertCode = async () => { await p.typeText("/"); await sleep(300); await p.typeText("Código"); await sleep(500); await p.key("Enter", "Enter", 13); await sleep(900); };
  const pick = async (sel: string, value: string) => { await setValue(p, `.bn-editor ${sel}`, value); await sleep(500); };
  await insertCode(); await p.typeText("const a = 20;");
  await pick("[data-code-language]", "javascript");
  await newFile("main");
  await p.click(".bn-editor [data-code-content]"); await p.key("End", "End", 35, 2); await sleep(200);
  await p.key("Enter", "Enter", 13, 8); await sleep(400);
  await insertCode(); await p.typeText("console.log(a + 1)");
  await fromMenu(STANDALONE, "main");
  await p.eval("[...document.querySelectorAll('.bn-editor button')].filter((b) => b.innerText === 'Ejecutar')[1].click()");
  await p.waitFor("!!document.querySelector('.bn-editor [data-run-output]')", 60000);
  expect(await p.eval<string>("document.querySelector('.bn-editor [data-run-output]').innerText")).toContain("21");
  expect(p.errors).toEqual([]);
}, 180000);

it("menú de ejecución con clic y con teclado, renombrar en un paso, colapsar y ocultar (se conserva al volver)", async () => {
  const p = page; // sigue en la página «ejecutar»: dos fragmentos de «main»
  const focus = () => p.eval<string>("document.activeElement.getAttribute('aria-label') ?? document.activeElement.innerText");
  const parts = () => p.eval<string>("[...document.querySelectorAll('[data-code-part]')].map((e) => e.textContent).join('|')");
  const output = () => p.eval<string>("document.querySelector('.bn-editor [data-run-output]')?.innerText ?? ''");
  const ctrlZ = () => p.key("z", "KeyZ", 90, 2);
  await fromMenu("[aria-label='Opciones de ejecución']", "Ejecutar este fragmento");
  await p.waitFor("!!document.querySelectorAll('.bn-editor [data-code-block]')[0].querySelector('[data-run-output]')", 60000);
  expect(await p.eval<string>("getComputedStyle(document.querySelector('[data-code-content]')).fontFamily")).toMatch(/mono/i);

  await p.eval("document.querySelectorAll(\"[aria-label='Opciones de ejecución']\")[1].focus()");
  await p.key("Enter", "Enter", 13); await sleep(300); await p.key("ArrowDown", "ArrowDown", 40); await p.key("Enter", "Enter", 13); await sleep(1500);
  expect(await focus()).toBe("Ejecutar");
  expect(await output()).toContain("ms");

  await fromMenu("[aria-label='Más opciones del código']", "Renombrar archivo");
  expect(await focus()).toBe("Nombre del archivo");
  await p.typeText("app.js"); await p.key("Enter", "Enter", 13); await sleep(500);
  expect(await parts()).toBe("app.js · 1/2|app.js · 2/2");
  expect(await focus()).toBe("Archivo del bloque: app.js · 1/2");
  await p.click(".bn-editor [data-code-content]"); await ctrlZ(); await sleep(500);
  expect(await parts()).toBe("main · 1/2|main · 2/2");

  await p.click("[aria-label='Colapsar código']"); await sleep(200);
  expect(await p.eval<number>("document.querySelector('[data-code-content]').getBoundingClientRect().height")).toBe(0);
  await p.click("[aria-label='Expandir código']"); await sleep(200);

  await fromMenu("[aria-label='Más opciones del código']", "Ocultar fragmento");
  expect(await focus()).toBe("Mostrar main, fragmento 1 de 2");
  await sleep(1200);
  await newPage(p, "otra"); await openFromTree(p, "ejecutar"); await sleep(1200);
  expect(await parts()).toBe("main · 1/2 · oculto|main · 2/2");
  await p.click(".bn-editor [data-code-block] button"); await sleep(400);
  expect(await parts()).toBe("main · 1/2|main · 2/2");
  expect(p.errors).toEqual([]);
}, 180000);
