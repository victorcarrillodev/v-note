// Sesión del corrector para una página: une ajustes, idioma de la página, motor y diccionario personal.
import { describe, it, expect, beforeEach } from "vitest";
import { createSpellSession } from "./spellSession";
import { PersonalDictionary } from "./personalDictionary";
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
  it("markAsEnglish añade globalmente si no choca y solo la aparición si choca con tilde española", async () => {
    const s = make();
    await s.markAsEnglish("Kubernetes", []);
    expect(personal.has("kubernetes")).toBe(true);
    await s.markAsEnglish("conclusion", ["conclusión"], 3);
    expect(personal.has("conclusion")).toBe(false);
    expect(personal.isOccurrenceIgnored("conclusion", "p1", 3)).toBe(true);
    expect(personal.isOccurrenceIgnored("conclusion", "p1", 20)).toBe(false);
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
  it("respeta ignoredWords persistidas, llama onIgnoreInPage y expone blockMode / forceLang", async () => {
    const persisted: string[] = [];
    const s = createSpellSession(
      { engine, personal, settings: () => settings },
      () => ({
        pageId: "p1",
        ignoredWords: ["Persisted"],
        blockOverrides: { b1: "off", b2: "en" },
        onIgnoreInPage: (w) => persisted.push(w),
      }),
    );
    expect(s.blockMode("b1")).toBe("off");
    expect(s.blockMode("b2")).toBe("en");
    expect(s.blockMode("b3")).toBeUndefined();
    expect(await s.check("persisted hola")).toEqual([]);
    s.ignoreInPage("Palabra");
    expect(persisted).toEqual(["palabra"]);
    expect((await s.check("hola", { forceLang: "en" })).map((m) => m.text)).toEqual(["hola"]);
  });
});
