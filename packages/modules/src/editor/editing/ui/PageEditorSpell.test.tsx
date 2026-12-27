// spec 018 §1 RF-1: el editor abierto quita el subrayado cuando la palabra se acepta desde otra superficie (título, Ajustes, respaldo).
import { describe, it, expect } from "vitest";
import { act, waitFor } from "@testing-library/react";
import { FakeClock } from "@vnote/shared";
import { ToastProvider } from "@vnote/shared/feedback";
import { PageService } from "@vnote/modules/content";
import { para, updateFor } from "@vnote/modules/content/testing/builders";
import { ThemeProvider, MemoryPreferences } from "@vnote/modules/settings/ui";
import { PersonalDictionary } from "@vnote/modules/spellcheck";
import { SpellcheckProvider } from "@vnote/modules/spellcheck/ui";
import { FakeEngine, MemoryPersonalStore } from "@vnote/modules/spellcheck/testing";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { makeController } from "../../session/ui/testSupport/withController";
import { PageEditor } from "./PageEditor";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;

const marks = () => [...document.querySelectorAll(".bn-editor .vn-misspelled")].map((e) => e.textContent);

async function mount() {
  const { controller, db } = await makeController();
  const r = await controller.createPage(null, "Estudio");
  if (!r.ok) throw new Error("x");
  await new PageService(db, new FakeClock(1_000)).saveUpdate(r.value.id, updateFor([para("Hola holaa")]));
  await controller.openDocument(r.value.id);
  const personal = new PersonalDictionary(new MemoryPersonalStore());
  const services = { engine: new FakeEngine({ "es-MX": ["hola"] }, { "es-MX:holaa": ["hola"] }), personal, settings: () => ({ enabled: true, langs: ["es-MX" as const] }) };
  await renderWithI18n(<SpellcheckProvider value={services}><ThemeProvider preferences={new MemoryPreferences()}><ToastProvider><PageEditor controller={controller} pageId={r.value.id} /></ToastProvider></ThemeProvider></SpellcheckProvider>);
  await waitFor(() => expect(marks()).toEqual(["holaa"]), { timeout: 5000 });
  return personal;
}

describe("corrector del editor: cambios hechos desde otra superficie", () => {
  it.each<[string, (d: PersonalDictionary) => void | Promise<void>]>([
    ["agregar al diccionario", (d) => d.add("holaa")],
    ["ignorar", (d) => d.ignoreInSession("holaa")],
    ["aplicar el diccionario del respaldo (replaceAll)", (d) => d.replaceAll(["holaa"])],
    ["importar una lista", (d) => d.importText("holaa")],
  ])("%s quita el subrayado sin reabrir la página", async (_name, change) => {
    const personal = await mount();
    await act(async () => { await change(personal); });
    await waitFor(() => expect(marks()).toEqual([]), { timeout: 1500 });
  });
});
