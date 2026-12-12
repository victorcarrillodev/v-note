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
});
