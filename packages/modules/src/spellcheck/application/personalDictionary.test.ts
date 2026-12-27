// T-4 (S6): lista personal, «ignorar» en sesión y en página.
import { describe, it, expect, beforeEach } from "vitest";
import { PersonalDictionary } from "./personalDictionary";
import { MemoryPersonalStore } from "./testSupport/fakes";

let store: MemoryPersonalStore, dict: PersonalDictionary;
beforeEach(async () => { store = new MemoryPersonalStore(); dict = new PersonalDictionary(store); await dict.load(); });

describe("PersonalDictionary", () => {
  it("agrega una palabra y la persiste", async () => {
    await dict.add("Tauri");
    expect(dict.has("tauri")).toBe(true);
    expect(dict.has("TAURI")).toBe(true);
    expect(store.words).toEqual(["tauri"]);
  });
  it("no duplica ni escribe de nuevo si ya existe", async () => {
    await dict.add("tauri"); await dict.add("Tauri");
    expect(dict.list()).toEqual(["tauri"]);
    expect(store.writes).toBe(1);
  });
  it("ignora palabras vacías", async () => {
    await dict.add("   ");
    expect(dict.list()).toEqual([]);
    expect(store.writes).toBe(0);
  });
  it("quita una palabra y lo persiste", async () => {
    await dict.add("tauri"); await dict.remove("Tauri");
    expect(dict.has("tauri")).toBe(false);
    expect(store.words).toEqual([]);
  });
  it("load recupera lo guardado", async () => {
    store.words = ["vite"];
    const d2 = new PersonalDictionary(store); await d2.load();
    expect(d2.has("vite")).toBe(true);
  });
  it("list devuelve ordenado y búsqueda filtra por subcadena", async () => {
    for (const w of ["zeta", "alfa", "beta"]) await dict.add(w);
    expect(dict.list()).toEqual(["alfa", "beta", "zeta"]);
    expect(dict.list("et")).toEqual(["beta", "zeta"]);
  });
  it("«ignorar una vez» vale para la sesión y no se guarda", async () => {
    dict.ignoreInSession("foo");
    expect(dict.isIgnored("Foo", "p1")).toBe(true);
    expect(store.writes).toBe(0);
    expect(dict.has("foo")).toBe(false);
  });
  it("«ignorar en la página» solo aplica a esa página", () => {
    dict.ignoreInPage("p1", "foo");
    expect(dict.isIgnored("foo", "p1")).toBe(true);
    expect(dict.isIgnored("foo", "p2")).toBe(false);
  });
  it("isIgnored incluye las palabras del diccionario personal", async () => {
    await dict.add("tauri");
    expect(dict.isIgnored("Tauri", "p9")).toBe(true);
  });
  it("importText fusiona sin duplicar y exportText es determinista", async () => {
    await dict.add("beta");
    await dict.importText("zeta\nBeta\nalfa\n");
    expect(dict.list()).toEqual(["alfa", "beta", "zeta"]);
    expect(dict.exportText()).toBe("alfa\nbeta\nzeta\n");
    expect(store.words).toEqual(["alfa", "beta", "zeta"]);
  });
  it("replaceAll deja exactamente la lista dada (normalizada) y persiste una vez", async () => {
    await dict.add("viejo");
    store.writes = 0;
    await dict.replaceAll(["Zeta", "alfa", "ZETA"]);
    expect(dict.list()).toEqual(["alfa", "zeta"]);
    expect(store.words).toEqual(["alfa", "zeta"]);
    expect(store.writes).toBe(1);
  });
  it("replaceAll con la misma lista no escribe", async () => {
    await dict.add("alfa");
    store.writes = 0;
    await dict.replaceAll(["alfa"]);
    expect(store.writes).toBe(0);
  });
  it("persiste las etiquetas de idioma y acepta la palabra lleve la que lleve (spec 018 RF-1)", async () => {
    await dict.add("deploy", "en");
    await dict.add("kubernetes", "tech");
    expect(dict.tagOf("deploy")).toBe("en");
    expect(dict.exportEntries()).toEqual(["deploy\ten", "kubernetes\ttech"]);
    for (const w of ["deploy", "kubernetes"]) expect(dict.isIgnored(w, "p1")).toBe(true);
    await dict.setTag("deploy", "tech");
    expect(dict.exportEntries()).toEqual(["deploy\ttech", "kubernetes\ttech"]);
  });
  it("agregar sin etiqueta una palabra que ya estaba como «en» la acepta también sin inglés permitido (spec 018 RF-1)", async () => {
    await dict.add("deploy", "en");
    await dict.add("deploy");
    expect(dict.tagOf("deploy")).toBeUndefined();
    expect(dict.isIgnored("deploy", "p1")).toBe(true);
  });
  it("distingue vacío de nunca usado, también al adoptar una lista vacía de otro equipo (spec 018)", async () => {
    expect(dict.backupEntries()).toBeNull();
    await dict.replaceAll([]);
    expect(dict.backupEntries()).toEqual([]);
    expect(store.writes).toBe(1);
    await dict.replaceAll([]);
    expect(store.writes).toBe(1);
    const reopened = new PersonalDictionary(store); await reopened.load();
    expect(reopened.backupEntries()).toEqual([]);
  });
});
