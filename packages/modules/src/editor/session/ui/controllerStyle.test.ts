// Cambios de estilo seguidos (RF-4.6): se suman en vez de pisarse, aunque el primero no haya llegado aún a la pantalla.
import { describe, it, expect, vi } from "vitest";
import { toYjs } from "@vnote/modules/content";
import { para } from "@vnote/modules/content/testing/builders";
import { makeController } from "./testSupport/withController";

const styleOf = (c: Awaited<ReturnType<typeof makeController>>["controller"], id: string) => c.getSnapshot().tree.find((n) => n.page.id === id)!.page.style;

describe("patchPageStyle", () => {
  it("dos cambios lanzados sin esperar se suman", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const a = controller.patchPageStyle(r.value.id, { typography: { body: "lora" } });
    const b = controller.patchPageStyle(r.value.id, { typography: { headings: "caveat" } });
    const c = controller.patchPageStyle(r.value.id, { accent: "blue" });
    await Promise.all([a, b, c]);
    expect(styleOf(controller, r.value.id)).toEqual({ typography: { body: "lora", headings: "caveat" }, accent: "blue" });
  });
  it("cada cambio es una entrada del historial", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    await Promise.all([controller.patchPageStyle(r.value.id, { accent: "red" }), controller.patchPageStyle(r.value.id, { accent: "green" })]);
    await controller.undoPageProps(r.value.id);
    expect(styleOf(controller, r.value.id)).toEqual({ accent: "red" });
    await controller.undoPageProps(r.value.id);
    expect(styleOf(controller, r.value.id)).toEqual({});
  });
  it("un fallo no deja la cola bloqueada", async () => {
    const { controller } = await makeController();
    const bad = await controller.patchPageStyle("no-existe", { accent: "red" });
    expect(bad.ok).toBe(false);
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    expect((await controller.patchPageStyle(r.value.id, { accent: "red" })).ok).toBe(true);
  });
});

describe("usePageStyleAsDefault", () => {
  it("toma el estilo actual de la página, incluidos los cambios que aún están en cola", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const change = controller.patchPageStyle(r.value.id, { accent: "purple" }); // sin esperar
    const def = await controller.usePageStyleAsDefault(r.value.id);
    await change;
    expect(def.ok && def.value).toEqual({ accent: "purple" });
    expect(await controller.defaultStyle()).toEqual({ accent: "purple" });
  });
});

describe("diccionarios (spec 018, RF-16)", () => {
  it("el de la página vive en su estilo; dos cambios seguidos no se pisan y se quitan por separado", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const words = controller.pageDictionary(r.value.id);
    await Promise.all([words.add("uno"), words.add("dos", "en")]);
    expect(words.entries()).toEqual([{ word: "dos", tag: "en" }, { word: "uno" }]);
    expect((await controller.getPage(r.value.id))?.style.spellIgnoredWords).toEqual(["dos\ten", "uno"]);
    await words.remove("dos"); await words.setTag("uno", "tech");
    expect(words.entries()).toEqual([{ word: "uno", tag: "tech" }]);
    // No es apariencia: ni restablecer lo borra ni pasa a las páginas nuevas.
    await controller.resetPageStyle(r.value.id);
    expect(words.entries()).toHaveLength(1);
    const def = await controller.usePageStyleAsDefault(r.value.id);
    expect(def.ok && def.value).toEqual({});
    await words.remove("uno");
    expect(words.entries()).toEqual([]);
  });
  it("la revisión del espacio recibe las palabras y el idioma de cada página", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    await controller.patchPageStyle(r.value.id, { spellIgnoredWords: ["holaa"], spellLangs: ["en-US"] });
    expect(await controller.pagesText()).toMatchObject([{ pageId: r.value.id, title: "A", ignoredWords: ["holaa"], override: ["en-US"] }]);
  });
  it("la revisión del espacio recibe el texto aún sin guardar, y cada guardado avisa una sola vez (RF-1)", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const s = await controller.openDocument(r.value.id);
    const saved = vi.fn();
    controller.subscribe(saved);
    s.doc.transact(() => toYjs([para("hola")], s.doc.getXmlFragment("doc")));
    expect(await controller.pagesText()).toMatchObject([{ title: "A", text: "hola" }]);
    await controller.pagesText(); // sin nada pendiente no guarda ni avisa: quien revisa al recibir el aviso no entra en bucle
    expect(saved).toHaveBeenCalledTimes(1);
    await s.dispose();
  });
});
