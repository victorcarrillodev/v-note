// spec 018 §1: el diccionario avisa de sus cambios y no pierde palabras cuando dos cosas pasan a la vez.
import { describe, it, expect, vi } from "vitest";
import { PersonalDictionary } from "./personalDictionary";
import { MemoryPersonalStore } from "./testSupport/fakes";

const make = () => { const store = new MemoryPersonalStore(); return { store, dict: new PersonalDictionary(store) }; };

describe("PersonalDictionary: avisos", () => {
  it.each<[string, (d: PersonalDictionary) => void | Promise<void>]>([
    ["add", (d) => d.add("nueva")],
    ["remove", (d) => d.remove("base")],
    ["setTag", (d) => d.setTag("base", "tech")],
    ["importText", (d) => d.importText("otra")],
    ["replaceAll", (d) => d.replaceAll(["otra"])],
    ["ignoreInSession", (d) => d.ignoreInSession("x")],
    ["ignoreOccurrence", (d) => d.ignoreOccurrence("p1", "x", 0)],
    ["ignoreInPage", (d) => d.ignoreInPage("p1", "x")],
  ])("%s avisa a quien escucha, y deja de avisar al soltarlo", async (_n, change) => {
    const { dict } = make(); await dict.add("base");
    const seen = vi.fn(); const stop = dict.subscribe(seen);
    await change(dict);
    expect(seen).toHaveBeenCalled();
    stop(); seen.mockClear();
    await dict.add("final");
    expect(seen).not.toHaveBeenCalled();
  });
  it("lo que no cambia nada no avisa", async () => {
    const { dict } = make(); await dict.add("base");
    const seen = vi.fn(); dict.subscribe(seen);
    await dict.add("base"); await dict.remove("nada"); await dict.replaceAll(["base"]);
    expect(seen).not.toHaveBeenCalled();
  });
  it("unignoreInPage deshace «Ignorar todas en la página»", () => {
    const { dict } = make();
    dict.ignoreInPage("p1", "holaa"); dict.unignoreInPage("p1", "Holaa");
    expect(dict.isIgnored("holaa", "p1")).toBe(false);
  });
});

describe("PersonalDictionary: simultaneidad", () => {
  it("replaceAll con la copia de partida conserva la palabra agregada durante la sincronización", async () => {
    const { store, dict } = make(); await dict.add("alfa");
    const snapshot = dict.exportEntries();
    await dict.add("nueva");
    await dict.replaceAll(["alfa", "remota"], snapshot);
    expect(store.words).toEqual(["alfa", "nueva", "remota"]);
  });
  it("una palabra agregada mientras se carga no se pierde", async () => {
    const { store, dict } = make(); store.words = ["guardada"];
    const read = store.read.bind(store);
    let release!: () => void; const gate = new Promise<void>((r) => { release = r; });
    vi.spyOn(store, "read").mockImplementationOnce(async () => { const w = await read(); await gate; return w; });
    const loading = dict.load();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    const adding = dict.add("nueva");
    release(); await Promise.all([loading, adding]);
    expect(dict.has("nueva")).toBe(true);
  });
});
