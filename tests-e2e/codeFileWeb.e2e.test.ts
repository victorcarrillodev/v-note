import { it, expect, beforeAll, afterAll } from "vitest";
import { startWeb, ensureSpace, newPage, setValue, type Web } from "./webHarness";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let web: Web;
let page: Awaited<ReturnType<Web["open"]>>;
beforeAll(async () => { web = await startWeb(4299, 9499); }, 180000);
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
  await pick("[data-code-mode]", "file");
  await p.click(".bn-editor [data-code-content]"); await p.key("End", "End", 35, 2); await sleep(200);
  await p.key("Enter", "Enter", 13, 8); await sleep(400); // Shift+Enter sale del bloque
  await insertCode(); await p.typeText("print(a)");
  await pick('[data-code-mode][data-value="standalone"]', "file"); await sleep(500);
  expect(await p.eval<string>("[...document.querySelectorAll('[data-code-part]')].map((e) => e.textContent).join('|')")).toBe("archivo · 1/2|archivo · 2/2");
  expect(await p.eval<string>("document.querySelectorAll('[data-code-language]')[1].getAttribute('data-value')")).toBe("python");
  expect(await p.eval<string>("[...document.querySelectorAll('[data-code-gutter]')].map((e) => e.textContent.replace(/\\n/g, ',')).join('|')")).toBe("1,2|3");
  expect(p.errors).toEqual([]);
}, 150000);
