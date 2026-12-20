// T-6 (S2,S8): comprobar un texto devuelve rangos de errores; las sugerencias se piden aparte.
import { describe, it, expect, beforeEach } from "vitest";
import { analyzeText, checkText, suggestFor } from "./checkText";
import { PersonalDictionary } from "./personalDictionary";
import { FakeEngine, MemoryPersonalStore } from "./testSupport/fakes";

const dicts = { "es-MX": ["hola", "mundo", "casa"], "en-US": ["hello", "world", "house"] };
let engine: FakeEngine, personal: PersonalDictionary;
beforeEach(async () => {
  engine = new FakeEngine(dicts, { "es-MX:cassa": ["casa"], "en-US:cassa": ["case", "casa"] });
  await engine.load("es-MX"); await engine.load("en-US");
  personal = new PersonalDictionary(new MemoryPersonalStore()); await personal.load();
});

describe("checkText", () => {
  it("devuelve rango exacto de cada palabra desconocida", async () => {
    const text = "hola cassa mundo";
    const [e] = await checkText(text, { engine, personal, langs: ["es-MX"], pageId: "p" });
    expect(e!.text).toBe("cassa");
    expect(text.slice(e!.start, e!.end)).toBe("cassa");
  });
  it("con ambos idiomas acepta palabras de cualquiera", async () => {
    const r = await checkText("hola world", { engine, personal, langs: ["es-MX", "en-US"], pageId: "p" });
    expect(r).toEqual([]);
  });
  it("no marca URLs, identificadores ni siglas", async () => {
    const r = await checkText("https://x.io miVariable API hola", { engine, personal, langs: ["es-MX"], pageId: "p" });
    expect(r).toEqual([]);
  });
  it("respeta el diccionario personal y los «ignorar»", async () => {
    await personal.add("tauri");
    personal.ignoreInPage("p", "foo");
    const r = await checkText("tauri foo bar", { engine, personal, langs: ["es-MX"], pageId: "p" });
    expect(r.map((x) => x.text)).toEqual(["bar"]);
    expect((await checkText("foo", { engine, personal, langs: ["es-MX"], pageId: "otra" })).map((x) => x.text)).toEqual(["foo"]);
  });
  it("sin idiomas activos no marca nada", async () => {
    expect(await checkText("asdf", { engine, personal, langs: [], pageId: "p" })).toEqual([]);
  });
  it("distingue corrección ortográfica, duda, posible inglés y redacción de pregunta", async () => {
    const res = await analyzeText("cassa xqz world. Como estas?", {
      engine,
      personal,
      langs: ["es-MX", "en-US"],
      primaryLang: "es-MX",
      englishLangs: ["en-US"],
      allowEnglish: true,
      pageId: "p",
    });
    expect(res.find((r) => r.text === "cassa")).toMatchObject({ kind: "spelling", isError: true, suggestions: ["casa"] });
    expect(res.find((r) => r.text === "xqz")).toMatchObject({ kind: "doubt", isError: true, suggestions: [] });
    expect(res.find((r) => r.text === "world")).toMatchObject({ kind: "english", isError: false });
    expect(res.find((r) => r.text === "Como estas?")).toMatchObject({ kind: "question", isError: true, suggestions: ["¿Cómo estas?"] });
  });
});

describe("suggestFor", () => {
  it("une sugerencias de los idiomas activos sin repetir y limita a 5", async () => {
    expect(await suggestFor("cassa", ["es-MX", "en-US"], engine)).toEqual(["casa", "case"]);
    const many = new FakeEngine({}, { "es-MX:x": ["1", "2", "3", "4", "5", "6", "7"] });
    await many.load("es-MX");
    expect(await suggestFor("x", ["es-MX"], many)).toHaveLength(5);
  });
});

describe("palabras pegadas y redacción", () => {
  it("clasifica «joined» y pone la partición primero", async () => {
    const e = new FakeEngine({ "es-MX": ["de", "casa", "hola"] });
    await e.load("es-MX");
    const [f] = await checkText("hola decasa", { engine: e, personal, langs: ["es-MX"], pageId: "p" });
    expect(f).toMatchObject({ kind: "joined", text: "decasa", suggestions: ["de casa"] });
  });
  it("incluye palabra repetida y espacios como hallazgos", async () => {
    const r = await checkText("hola hola,mundo", { engine, personal, langs: ["es-MX"], pageId: "p" });
    expect(r.map((f) => f.kind).sort()).toEqual(["repeated", "spacing"]);
  });
  it("«aqui» es corrección de tilde, no palabras pegadas", async () => {
    const e = new FakeEngine({ "es-MX": ["a", "qui", "hola"] }, { "es-MX:aqui": ["aquí"] });
    await e.load("es-MX");
    const [f] = await checkText("hola aqui", { engine: e, personal, langs: ["es-MX"], pageId: "p" });
    expect(f).toMatchObject({ kind: "spelling", suggestions: ["aquí"] });
  });
  it("R1: colisión inglés/español sin tilde se marca como error español en oración española", async () => {
    const e = new FakeEngine(
      { "es-MX": ["en", "funciona"], "en-US": ["conclusion"] },
      { "es-MX:conclusion": ["conclusión"] },
    );
    await e.load("es-MX"); await e.load("en-US");
    const [f] = await checkText("en conclusion funciona", {
      engine: e, personal, langs: ["es-MX", "en-US"], primaryLang: "es-MX", allowEnglish: true, pageId: "p",
    });
    expect(f).toMatchObject({ text: "conclusion", kind: "spelling", isError: true, suggestions: ["conclusión"] });
  });
  it("acepta Spanglish técnico conjugado y sugiere inglés en préstamo mal escrito", async () => {
    const e = new FakeEngine(
      { "es-MX": ["el", "del", "ayer"], "en-US": ["deployment"] },
      { "en-US:deploiment": ["deployment"] },
    );
    await e.load("es-MX"); await e.load("en-US");
    expect(await checkText("debuggeamos ayer", {
      engine: e, personal, langs: ["es-MX", "en-US"], primaryLang: "es-MX", allowEnglish: true, pageId: "p",
    })).toEqual([]);
    const [f] = await checkText("el deploiment del ayer", {
      engine: e, personal, langs: ["es-MX", "en-US"], primaryLang: "es-MX", allowEnglish: true, pageId: "p",
    });
    expect(f?.text).toBe("deploiment");
    expect(f?.kind).toBe("spelling");
    expect(f?.suggestions?.[0]).toBe("deployment");
  });
});
