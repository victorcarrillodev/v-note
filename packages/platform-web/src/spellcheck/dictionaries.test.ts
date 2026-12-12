// @vitest-environment node
// T-8 (S5): los 4 diccionarios van empaquetados, en UTF-8 y con su licencia documentada.
import { describe, it, expect } from "vitest";
import { readFile, stat } from "node:fs/promises";
import { LANGUAGES } from "@vnote/modules/spellcheck";
import { webDictionaryLoader, DICTIONARY_URLS } from "./webDictionaryLoader";

const file = (name: string) => new URL(`./dictionaries/${name}`, import.meta.url);

describe.each(LANGUAGES)("diccionario %s", (lang) => {
  it("tiene .aff, .dic y licencia no vacíos", async () => {
    for (const ext of ["aff", "dic", "license"]) expect((await stat(file(`${lang}.${ext}`))).size).toBeGreaterThan(100);
  });
  it("está en UTF-8 (el adaptador decodifica como texto)", async () => {
    expect(await readFile(file(`${lang}.aff`), "utf8")).toMatch(/^SET UTF-8/m);
  });
  it("figura en el aviso de terceros", async () => {
    expect(await readFile(file("THIRD_PARTY.md"), "utf8")).toContain(lang);
  });
  it("tiene URL de descarga para el navegador", () => {
    expect(DICTIONARY_URLS[lang].aff).toMatch(/\.aff/);
    expect(DICTIONARY_URLS[lang].dic).toMatch(/\.dic/);
  });
});

describe("webDictionaryLoader", () => {
  it("baja .aff y .dic con fetch y los devuelve como texto", async () => {
    const asked: string[] = [];
    const load = webDictionaryLoader(async (u) => { asked.push(String(u)); return new Response(`txt:${u}`); });
    const d = await load("es-MX");
    expect(asked).toHaveLength(2);
    expect(d.aff).toContain(".aff");
    expect(d.dic).toContain(".dic");
  });
  it("falla con un mensaje claro si la descarga no es 200", async () => {
    const load = webDictionaryLoader(async () => new Response("", { status: 404 }));
    await expect(load("en-US")).rejects.toThrow(/en-US/);
  });
});
