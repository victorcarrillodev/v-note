import { it, expect, beforeAll, afterAll } from "vitest";
import { startWeb, ensureSpace, newPage, type Web } from "./webHarness";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let web: Web;
beforeAll(async () => { web = await startWeb(4232, 9432); }, 180000);
afterAll(async () => { await web?.closeAll(); web?.stop(); });
it("Enter y Ctrl+Enter saltan de línea dentro del bloque de código; Shift+Enter sale", async () => {
  const p = await web.open();
  await ensureSpace(p);
  await newPage(p, "codigo");
  await p.click(".bn-editor");
  await p.typeText("/"); await sleep(300); await p.typeText("Código"); await sleep(500); await p.key("Enter", "Enter", 13); await sleep(900);
  const code = () => p.eval<string>("document.querySelector('[data-code-content]').textContent");
  const blocks = () => p.eval<number>("document.querySelectorAll('[data-content-type]').length");
  await p.typeText("hola"); await p.key("Enter", "Enter", 13); await sleep(300);
  await p.typeText("b"); await p.key("Enter", "Enter", 13, 2); await sleep(300);
  await p.typeText("c"); await sleep(300);
  expect(await code()).toBe("hola\nb\nc");
  expect(await blocks()).toBe(1);
  // Dos Enter seguidos dejan una línea en blanco, sin salirse del bloque.
  await p.key("Enter", "Enter", 13); await p.key("Enter", "Enter", 13); await sleep(300); await p.typeText("d"); await sleep(300);
  expect(await code()).toBe("hola\nb\nc\n\nd");
  // Shift+Enter sale del bloque: lo siguiente se escribe en un párrafo nuevo.
  await p.key("Enter", "Enter", 13, 8); await sleep(500); await p.typeText("fuera"); await sleep(500);
  expect(await code()).toBe("hola\nb\nc\n\nd");
  expect(await blocks()).toBe(2);
  expect(p.errors).toEqual([]);
}, 150000);
