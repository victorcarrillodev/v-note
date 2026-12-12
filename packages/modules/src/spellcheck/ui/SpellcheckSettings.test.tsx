// Sección de Ajustes: corrector (idiomas) + diccionario personal, con el almacén de preferencias del dispositivo.
import { describe, it, expect } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { PersonalDictionary } from "../application/personalDictionary";
import { FakeEngine, MemoryPersonalStore } from "../application/testSupport/fakes";
import { loadSpellSettings } from "../application/spellPrefs";
import { SpellcheckProvider } from "./SpellcheckContext";
import { SpellcheckSettings } from "./SpellcheckSettings";

const prefs = () => { const m = new Map<string, string>(); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };
async function setup(withProvider = true) {
  const p = prefs();
  const personal = new PersonalDictionary(new MemoryPersonalStore()); await personal.load(); await personal.add("tauri");
  const ui = <SpellcheckSettings preferences={p} />;
  const services = { engine: new FakeEngine({}), personal, settings: () => loadSpellSettings(p) };
  renderWithDictionaries(withProvider ? <SpellcheckProvider value={services}>{ui}</SpellcheckProvider> : ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });
  return { p };
}

describe("SpellcheckSettings", () => {
  it("sin servicios del corrector no muestra nada", async () => {
    await setup(false);
    expect(screen.queryByText("Corrector ortográfico")).not.toBeInTheDocument();
  });
  it("muestra los ajustes y el diccionario personal", async () => {
    await setup();
    expect(await screen.findByRole("switch", { name: "Activar el corrector ortográfico" })).toBeChecked();
    expect(screen.getByText("tauri")).toBeInTheDocument();
  });
  it("cambiar un idioma lo guarda en las preferencias", async () => {
    const { p } = await setup();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Español (España)" }));
    expect(loadSpellSettings(p).langs).toEqual(["es-MX", "es-ES", "en-US"]);
  });
});
