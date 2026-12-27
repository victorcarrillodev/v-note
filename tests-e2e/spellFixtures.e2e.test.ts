// Corrector (spec 018 §1): el subrayado se quita al instante (RF-1) y «Cambiar por» acepta teclas reales (RF-6), en navegador real.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { clickButton, ensureSpace, goToSpellError, newPage, startWeb, type Web } from "./webHarness";

let web: Web;
let p: Awaited<ReturnType<Web["open"]>>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const EDITOR = ".bn-editor";
const TITLE_MIRROR = ".vn-spellfield-mirror";
const MENU = `document.querySelector('[role="menu"][aria-label^="Corrector ortográfico:"]')`;
const FIELD = `document.getElementById([...document.querySelectorAll('label')].find(l => l.innerText.trim() === 'Cambiar por')?.htmlFor)`;

/** Palabras subrayadas dentro de `root` (editor o espejo del título). */
const marks = (root: string) => p.eval<string[]>(`[...document.querySelectorAll('${root} .vn-misspelled, ${root} .vn-spell-doubt')].map(e => e.textContent)`);
const waitMark = (root: string, word: string) => p.waitFor(`[...document.querySelectorAll('${root} .vn-misspelled, ${root} .vn-spell-doubt')].some(e => e.textContent === ${JSON.stringify(word)})`, 30000);
/** Más que el debounce (200/300 ms) y una vuelta del worker: si el subrayado va a volver, ya volvió. */
const settle = () => sleep(1500);
const typeKeys = async (text: string) => {
  for (const ch of text) { await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); await sleep(120); }
};
const write = async (text: string) => { await p.click(EDITOR); await p.typeText(text); };
const menuOn = async (root: string, word: string) => {
  // por coordenadas: ProseMirror redibuja y borra cualquier atributo que se ponga en la decoración
  const { x, y } = await p.eval<{ x: number; y: number }>(`(() => { const r = [...document.querySelectorAll('${root} .vn-misspelled, ${root} .vn-spell-doubt')].find(e => e.textContent === ${JSON.stringify(word)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await p.mouse("mouseMoved", x, y); await p.mouse("mousePressed", x, y); await p.mouse("mouseReleased", x, y);
  await sleep(200);
  await p.key(".", "Period", 190, 2);
  await p.waitFor(`!!${MENU}`, 5000);
};
const pickMenu = (label: string) => p.eval(`[...${MENU}.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(label)}).click()`);

beforeAll(async () => { web = await startWeb(4243, 9443); p = await web.open(); await ensureSpace(p); }, 180000);
beforeEach(async () => { await p.eval(`[...document.querySelectorAll('[data-side-panel] button')].find(b => b.getAttribute('aria-label') === 'Cerrar')?.click()`); });
afterAll(async () => { await web?.closeAll(); web?.stop(); });

describe("RF-1: el subrayado se quita al instante en el editor", () => {
  it("«Agregar al diccionario» desde el menú", async () => {
    await newPage(p, "Uno");
    await write("Hola blorfina mundo y otra blorfina aquí. ");
    await waitMark(EDITOR, "blorfina");
    await menuOn(EDITOR, "blorfina"); await pickMenu("Agregar al diccionario"); await settle();
    expect(await marks(EDITOR)).toEqual([]);
  }, 60000);

  it("«Agregar al diccionario», «Ignorar» y «Cambiar» desde el panel", async () => {
    await newPage(p, "Dos");
    await write("Hola blorfeta mundo y blorfito aquí con cassa grande. ");
    await waitMark(EDITOR, "blorfeta"); await waitMark(EDITOR, "cassa");
    await clickButton(p, "Ortografía");
    await goToSpellError(p, "blorfeta");
    await clickButton(p, "Agregar al diccionario"); await settle();
    expect(await marks(EDITOR)).toEqual(["blorfito", "cassa"]);
    await goToSpellError(p, "blorfito");
    await clickButton(p, "Ignorar"); await settle();
    expect(await marks(EDITOR)).toEqual(["cassa"]);
    await goToSpellError(p, "cassa");
    await p.waitFor(`${FIELD}.value === 'casa'`, 10000);
    await clickButton(p, "Cambiar"); await settle();
    expect(await marks(EDITOR)).toEqual([]);
  }, 60000);

  it("agregar en el editor también lo quita del título abierto", async () => {
    await newPage(p, "Plan blorfuna");
    await write("Hola blorfuna mundo. ");
    await waitMark(EDITOR, "blorfuna"); await waitMark(TITLE_MIRROR, "blorfuna");
    await menuOn(EDITOR, "blorfuna"); await pickMenu("Agregar al diccionario"); await settle();
    expect(await marks(EDITOR)).toEqual([]);
    expect(await marks(TITLE_MIRROR)).toEqual([]);
  }, 60000);
});

describe("RF-6: «Cambiar por» acepta texto", () => {
  it("lo tecleado con el panel abierto entra completo en el campo y el foco no se va", async () => {
    await newPage(p, "Campo");
    await write("Hola cassa mundo. ");
    await waitMark(EDITOR, "cassa");
    await p.eval(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Ortografía' || b.getAttribute('aria-label') === 'Ortografía').setAttribute('data-e2e-open', '')`);
    await p.click("[data-e2e-open]");
    await p.waitFor("!!document.querySelector('[data-side-panel]')");
    await goToSpellError(p, "cassa"); await sleep(500);
    await p.eval(`${FIELD}.setAttribute('data-e2e-field', '')`);
    await p.click("[data-e2e-field]"); await p.eval(`${FIELD}.select()`);
    await typeKeys("cabaña azul");
    expect(await p.eval<string>(`${FIELD}.value`)).toBe("cabaña azul");
    expect(await p.eval<boolean>(`document.activeElement === ${FIELD}`)).toBe(true);
    expect(await p.eval<string>(`document.querySelector('${EDITOR}').innerText.trim()`)).toBe("Hola cassa mundo."); // nada cayó en la nota
  }, 60000);
});

describe("corrector nativo del navegador", () => {
  it("está apagado en el editor y en los campos con corrector propio", async () => {
    await newPage(p, "Nativo blorfoda");
    await write("Hola blorfoda mundo. ");
    await waitMark(EDITOR, "blorfoda"); await waitMark(TITLE_MIRROR, "blorfoda"); // el nuestro está activo en los dos
    expect(await p.eval<boolean[]>(`[...document.querySelectorAll('${EDITOR}')].map(e => e.spellcheck)`)).toEqual([false]);
    const fields = await p.eval<boolean[]>(`[...document.querySelectorAll('${TITLE_MIRROR}')].map(m => m.previousElementSibling.matches('input, textarea') ? m.previousElementSibling.spellcheck : null)`);
    expect(fields.length).toBeGreaterThan(0);
    expect(fields.every((s) => s === false)).toBe(true);
  }, 60000);
});
