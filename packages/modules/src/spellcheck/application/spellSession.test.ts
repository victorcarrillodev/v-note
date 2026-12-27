// Sesión del corrector para una página: une ajustes, idioma de la página, motor y diccionario personal.
import { describe, it, expect, beforeEach } from "vitest";
import { createSpellSession } from "./spellSession";
import { PersonalDictionary } from "./personalDictionary";
import { createListDictionary } from "./listDictionary";
import { FakeEngine, MemoryPersonalStore } from "./testSupport/fakes";
import type { SpellSettings } from "../domain/spellSettings";

let engine: FakeEngine, personal: PersonalDictionary, settings: SpellSettings, override: string[] | undefined;
const make = () => createSpellSession({ engine, personal, settings: () => settings }, () => ({ pageId: "p1", override }));
beforeEach(async () => {
  engine = new FakeEngine({ "es-MX": ["hola"], "en-US": ["hello"], "en-GB": ["hello", "colour"] }, { "es-MX:holaa": ["hola"] });
  personal = new PersonalDictionary(new MemoryPersonalStore()); await personal.load();
  settings = { enabled: true, langs: ["es-MX", "en-US"] }; override = undefined;
});

describe("createSpellSession", () => {
  it("carga solo los idiomas activos, una vez, antes de revisar", async () => {
    const s = make();
    expect(await s.check("hola hello")).toEqual([]);
    await s.check("hola");
    expect([...engine.loaded]).toEqual(["es-MX", "en-US"]);
  });
  it("marca lo que ningún idioma activo conoce", async () => {
    expect((await make().check("hola wrold")).map((m) => m.text)).toEqual(["wrold"]);
  });
  it("el idioma de la página manda sobre el global", async () => {
    override = ["en-GB"];
    expect((await make().check("colour hola")).map((m) => m.text)).toEqual(["hola"]);
  });
  it("lee los ajustes en cada revisión (cambian sin recrear la sesión)", async () => {
    const s = make();
    expect(await s.check("hello")).toEqual([]);
    settings = { enabled: true, langs: ["es-MX"] };
    expect((await s.check("hello")).map((m) => m.text)).toEqual(["hello"]);
    settings = { enabled: false, langs: ["es-MX"] };
    expect(await s.check("hello")).toEqual([]);
  });
  it("sugiere con los idiomas activos", async () => {
    expect(await make().suggest("holaa")).toEqual(["hola"]);
  });
  it("agregar, ignorar una vez e ignorar en la página dejan de marcar la palabra", async () => {
    const s = make();
    await s.add("tauri");
    s.ignoreOnce("vite");
    s.ignoreInPage("zeta");
    expect(await s.check("tauri vite zeta otra")).toHaveLength(1);
    expect((await s.check("zeta")).length).toBe(0);
  });
  it("autoCorrect está encendido por defecto en español e inglés y respeta autoCorrect=false", () => {
    const s = make();
    expect(s.autoCorrect()).toBe(true);
    expect(s.isSpanishPrimary()).toBe(true);
    override = ["en-GB"];
    expect(s.primaryLang()).toBe("en-GB");
    expect(s.isSpanishPrimary()).toBe(false);
    expect(s.autoCorrect()).toBe(true);
    settings = { ...settings, autoCorrect: false };
    expect(s.autoCorrect()).toBe(false);
  });
  it("recordAutoCorrectRevert suprime tras 2 reversiones (fallback en memoria)", () => {
    const s = make();
    expect(s.isAutoCorrectSuppressed("tambien")).toBe(false);
    s.recordAutoCorrectRevert("tambien");
    expect(s.isAutoCorrectSuppressed("tambien")).toBe(false);
    s.recordAutoCorrectRevert("tambien");
    expect(s.isAutoCorrectSuppressed("tambien")).toBe(true);
  });
  it("agregar una palabra en inglés la marca «en» y vale siempre, aunque choque con español o el inglés esté apagado (spec 018)", async () => {
    const s = make();
    await s.add("conclusion", "global", "english");
    expect(personal.tagOf("conclusion")).toBe("en");
    settings = { ...settings, allowEnglish: false };
    expect(await s.check("hola conclusion")).toEqual([]);
  });
  it("agrega en el alcance elegido, vale desde cualquiera y se puede deshacer", async () => {
    const list = (words: string[]) => createListDictionary({ read: () => words, update: async (change) => { words = change(words); }, subscribe: () => () => {} });
    const dictionary = list([]), workspace = list([]);
    const s = createSpellSession({ engine, personal, workspace, settings: () => settings }, () => ({ pageId: "p1", dictionary, ignoredWords: dictionary.entries().map((e) => e.word) }));
    expect(s.scopes()).toEqual(["page", "workspace", "global"]);
    expect(make().scopes()).toEqual(["global"]);
    const undo = await s.add("paginaa", "page");
    await s.add("espacioo", "workspace", "english");
    expect(workspace.entries()).toEqual([{ word: "espacioo", tag: "en" }]);
    expect(personal.list()).toEqual([]);
    expect(await s.check("paginaa espacioo")).toEqual([]);
    await undo();
    expect((await s.check("paginaa espacioo")).map((m) => m.text)).toEqual(["paginaa"]);
  });
  it("ignorar una aparición no afecta a las demás", async () => {
    const s = make();
    s.ignoreOnce("holaa", 0);
    expect((await s.check("holaa hola holaa")).map((m) => m.start)).toEqual([11]);
  });
  it("ignorar todas en la página se deshace", async () => {
    const s = make();
    const undo = s.ignoreInPage("holaa");
    expect(await s.check("holaa")).toEqual([]);
    undo();
    expect(await s.check("holaa")).toHaveLength(1);
  });
  it("revisar como otra página usa sus palabras, su idioma y lo ignorado en ella", async () => {
    const s = make();
    personal.ignoreInPage("p2", "zeta");
    expect(await s.check("zeta propia", { page: { pageId: "p2", ignoredWords: ["propia\ten"] } })).toEqual([]);
    expect(await s.check("zeta propia")).toHaveLength(2);
    expect((await s.check("hola", { page: { pageId: "p2", override: ["en-GB"] } })).map((m) => m.text)).toEqual(["hola"]);
  });
  it("spanishOnly desactiva la aceptación de inglés aunque el ajuste global incluya en-US", async () => {
    const s = createSpellSession(
      { engine, personal, settings: () => settings },
      () => ({ pageId: "p1", override, spanishOnly: true }),
    );
    expect((await s.check("hola hello")).map((m) => m.text)).toEqual(["hello"]);
  });
  it("noCloud impide llamar al motor gramatical en la nube aunque cloudGrammar esté activo", async () => {
    const calls: Array<{ allowCloud?: boolean }> = [];
    const grammarEngine = {
      check: async (req: { allowCloud?: boolean }) => {
        calls.push({ ...(req.allowCloud !== undefined ? { allowCloud: req.allowCloud } : {}) });
        return [];
      },
    };
    settings = { ...settings, cloudGrammar: true };
    const sCloud = createSpellSession(
      { engine, personal, settings: () => settings, grammarEngine },
      () => ({ pageId: "p1" }),
    );
    await sCloud.check("hola");
    expect(calls).toEqual([{ allowCloud: true }]);

    calls.length = 0;
    const sNoCloud = createSpellSession(
      { engine, personal, settings: () => settings, grammarEngine },
      () => ({ pageId: "p1", noCloud: true }),
    );
    await sNoCloud.check("hola");
    expect(calls).toEqual([]);
  });
  it("respeta ignoredWords persistidas y expone blockMode / forceLang", async () => {
    const s = createSpellSession(
      { engine, personal, settings: () => settings },
      () => ({
        pageId: "p1",
        ignoredWords: ["Persisted"],
        blockOverrides: { b1: "off", b2: "en" },
      }),
    );
    expect(s.blockMode("b1")).toBe("off");
    expect(s.blockMode("b2")).toBe("en");
    expect(s.blockMode("b3")).toBeUndefined();
    expect(await s.check("persisted hola")).toEqual([]);
    expect((await s.check("hola", { forceLang: "en" })).map((m) => m.text)).toEqual(["hola"]);
  });
});
