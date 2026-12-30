// E2E real en Chrome con Pyodide y la CSP exacta de la app de escritorio:
// verifica el flujo completo de `input()` interactivo (sin alertas rojas, múltiples turnos, EOF y cero violaciones CSP).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { Page, launchChrome } from "./cdp";
import { clickButton, ensureSpace, newPage, setValue } from "./webHarness";

const WEB = resolve(__dirname, "../apps/web");
const DIST = join(WEB, "dist");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIME: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".zip": "application/zip",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

const conf = JSON.parse(readFileSync(resolve(__dirname, "../apps/desktop/src-tauri/tauri.conf.json"), "utf8")) as {
  app: { security: { csp: Record<string, string> } };
};
const CSP = Object.entries(conf.app.security.csp)
  .map(([k, v]) => `${k} ${v}`)
  .join("; ");

let server: Server, chrome: { stop(): void }, page: Page;

beforeAll(async () => {
  execFileSync("bunx", ["vite", "build"], { cwd: WEB, stdio: "ignore" });
  server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
    let file = join(DIST, path === "/" ? "index.html" : path);
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
    res.setHeader("Content-Type", MIME[extname(file)] ?? "application/octet-stream");
    res.setHeader("Content-Security-Policy", CSP);
    res.end(readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(4198, r));
  chrome = await launchChrome(9398);
  page = await Page.open(9398, "http://localhost:4198/");
  await ensureSpace(page);
  await newPage(page, "Python Input");
  await page.click(".bn-editor");
  await page.typeText("/");
  await sleep(400);
  await page.typeText("código");
  await sleep(400);
  await page.key("Enter", "Enter", 13);
  await sleep(500);
  await setValue(page, ".bn-editor [data-code-language]", "python");
}, 240_000);

afterAll(async () => {
  await page?.close().catch(() => {});
  chrome?.stop();
  server?.close();
});

const output = () => page.eval<string>("document.querySelector('.bn-editor [data-run-output]')?.innerText ?? ''");
const hasAlert = () => page.eval<boolean>("!!document.querySelector('.bn-editor [data-run-output] [role=alert]')");

async function runPython(code: string, waitMs = 60_000) {
  await page.eval(`(() => {
    const { view } = document.querySelector('.bn-editor').editor;
    const tr = view.state.tr;
    view.state.doc.descendants((node, pos) => {
      if (node.type.name === 'codeBlock') {
        tr.replaceWith(pos + 1, pos + node.nodeSize - 1, ${JSON.stringify(code)} ? view.state.schema.text(${JSON.stringify(code)}) : []);
      }
    });
    view.dispatch(tr);
  })()`);
  await sleep(250);
  await page.eval("document.querySelector('.bn-editor [data-run-output] button')?.click()");
  await clickButton(page, "Ejecutar");
  await page.waitFor("!!document.querySelector('.bn-editor [data-run-output]')", waitMs);
}

async function submitLine(text: string, via: "enter" | "button" = "enter") {
  await page.waitFor("!!document.querySelector('.bn-editor [data-run-interactive-input] input')", 30_000);
  await page.click(".bn-editor [data-run-interactive-input] input");
  await page.typeText(text);
  if (via === "button") {
    await clickButton(page, "Enviar");
  } else {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  }
}

async function waitOutputIncludes(needle: string, timeout = 30_000) {
  try {
    await page.waitFor(`document.querySelector('.bn-editor [data-run-output]')?.innerText.includes(${JSON.stringify(needle)})`, timeout);
  } catch (e) {
    const cur = await output().catch(() => "<sin salida>");
    throw new Error(`${String(e)} | salida actual=${JSON.stringify(cur)}`);
  }
}

describe("Python input() interactivo en Chrome real con CSP de escritorio", () => {
  it("pide un valor con prompt sin alerta roja, acepta Enter y muestra la salida", async () => {
    await runPython('nombre = input("Nombre: ")\nprint("Hola", nombre)', 180_000);
    await page.waitFor("!!document.querySelector('.bn-editor [data-run-interactive-input]')", 180_000);
    expect(await hasAlert()).toBe(false);
    expect(await output()).toContain("Nombre:");

    await submitLine("Ada", "enter");
    await waitOutputIncludes("Hola Ada");
    expect(await hasAlert()).toBe(false);
    expect(await output()).toContain("Nombre: Ada");
    expect(await output()).toContain("Hola Ada");
  }, 240_000);

  it("soporta múltiples input() consecutivos y conversión con int()", async () => {
    await runPython('a = int(input("A: "))\nb = int(input("B: "))\nprint("Total:", a + b)');
    await waitOutputIncludes("A:");
    await submitLine("19", "button");
    await waitOutputIncludes("B:");
    await submitLine("23", "enter");
    await waitOutputIncludes("Total: 42");
    expect(await hasAlert()).toBe(false);
  }, 120_000);

  it("envía EOF correctamente al pulsar el botón EOF", async () => {
    await runPython('try:\n  input("x: ")\nexcept EOFError:\n  print("eof-ok")');
    await page.waitFor("!!document.querySelector('.bn-editor [data-run-interactive-input]')", 30_000);
    await clickButton(page, "Fin de entrada (EOF)");
    await waitOutputIncludes("eof-ok");
    expect(await hasAlert()).toBe(false);
  }, 120_000);

  it("no genera violaciones de CSP ni errores de consola", () => {
    const cspErrors = page.errors.filter((e) => /Content Security Policy|Refused to|violates/i.test(e));
    expect(cspErrors).toEqual([]);
    expect(page.errors).toEqual([]);
  });
});
