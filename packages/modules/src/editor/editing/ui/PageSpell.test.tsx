// spec 018 §1: corrector del editor con los tres alcances, «Deshacer» y el corrector del navegador apagado.
// El diccionario de textos del corrector no se carga aquí: los nombres son sus claves.
import { describe, it, expect } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FakeClock } from "@vnote/shared";
import { ToastProvider } from "@vnote/shared/feedback";
import { PageService } from "@vnote/modules/content";
import { para, updateFor } from "@vnote/modules/content/testing/builders";
import { ThemeProvider, MemoryPreferences } from "@vnote/modules/settings/ui";
import { PersonalDictionary, SPELL_REVIEW_EVENT, saveSpellSettings, DEFAULT_SPELL_SETTINGS } from "@vnote/modules/spellcheck";
import { SpellcheckProvider } from "@vnote/modules/spellcheck/ui";
import { FakeEngine, MemoryPersonalStore } from "@vnote/modules/spellcheck/testing";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { makeController } from "../../session/ui/testSupport/withController";
import { PageEditor } from "./PageEditor";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;

const marks = () => [...document.querySelectorAll(".bn-editor .vn-misspelled")].map((e) => e.textContent);
const editor = () => document.querySelector(".bn-editor")!;

async function mount(english: { words?: string[]; allowEnglish?: boolean } = {}) {
  const { controller, db } = await makeController();
  const r = await controller.createPage(null, "Estudio");
  if (!r.ok) throw new Error("x");
  await new PageService(db, new FakeClock(1_000)).saveUpdate(r.value.id, updateFor([para("Hola holaa")]));
  const personal = new PersonalDictionary(new MemoryPersonalStore());
  const settings = { ...DEFAULT_SPELL_SETTINGS, enabled: true, langs: ["es-MX" as const], ...(english.allowEnglish === undefined ? {} : { allowEnglish: english.allowEnglish }) };
  const services = { engine: new FakeEngine({ "es-MX": ["hola"], ...(english.words ? { "en-US": english.words } : {}) }, { "es-MX:holaa": ["hola"] }), personal, workspace: controller.dictionary, settings: () => settings };
  await renderWithI18n(<SpellcheckProvider value={services}><ThemeProvider preferences={new MemoryPreferences()}><ToastProvider><PageEditor controller={controller} pageId={r.value.id} /></ToastProvider></ThemeProvider></SpellcheckProvider>);
  await waitFor(() => expect(marks()).toEqual(["holaa"]), { timeout: 5000 });
  return { controller, pageId: r.value.id, personal, settings };
}

describe("corrector de la página", () => {
  it.each(["page", "workspace"] as const)("agregar en el alcance «%s» quita la marca, avisa y «Deshacer» la devuelve", async (scope) => {
    const { controller, pageId, personal } = await mount();
    const words = () => (scope === "page" ? controller.pageDictionary(pageId) : controller.dictionary).entries().map((e) => e.word);
    act(() => { window.dispatchEvent(new Event(SPELL_REVIEW_EVENT)); });
    await userEvent.click(await screen.findByRole("button", { name: "spell.scope.choose" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: `spell.scope.${scope}` }));
    await waitFor(() => expect(marks()).toEqual([]));
    expect(words()).toEqual(["holaa"]);
    expect(personal.list()).toEqual([]);
    await userEvent.click(await screen.findByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(marks()).toEqual(["holaa"]));
    expect(words()).toEqual([]);
  });
  it.each(["page", "workspace", "global"] as const)("«Posible palabra en inglés» se agrega como inglés permitido en el alcance «%s» (spec 018 RF-5)", async (scope) => {
    const { controller, pageId, personal } = await mount({ words: ["holaa"], allowEnglish: false });
    const entries = () => ({ page: controller.pageDictionary(pageId), workspace: controller.dictionary, global: personal })[scope].entries();
    act(() => { window.dispatchEvent(new Event(SPELL_REVIEW_EVENT)); });
    expect(await screen.findByText("spell.kind.english")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "spell.scope.choose" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: `spell.scope.${scope}` }));
    await waitFor(() => expect(marks()).toEqual([]));
    expect(entries()).toEqual([{ word: "holaa", tag: "en" }]);
  });
  it("apaga el corrector del navegador solo mientras el nuestro está encendido", async () => {
    const { settings } = await mount();
    expect(editor()).toHaveAttribute("spellcheck", "false");
    settings.enabled = false;
    act(() => { saveSpellSettings(new MemoryPreferences(), settings); });
    await waitFor(() => expect(editor()).not.toHaveAttribute("spellcheck", "false"));
  });
});
