// Ajustes y atajos globales en la aplicación (RF-20, T-143, T-144).
import { describe, it, expect } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock } from "@vnote/shared";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { MemoryPreferences } from "@vnote/modules/settings/ui";
import { saveBindings, loadBindings } from "@vnote/modules/settings/ui";
import { PageService, PagesRepo } from "@vnote/modules/content";
import { DEFAULT_SPELL_SETTINGS, PersonalDictionary, loadWorkspaceWords, saveWorkspaceWords } from "@vnote/modules/spellcheck";
import { SpellcheckProvider } from "@vnote/modules/spellcheck/ui";
import { FakeEngine, MemoryPersonalStore } from "@vnote/modules/spellcheck/testing";
import { App } from "./App";
import { choose } from "@vnote/shared/testing";

async function mount(prefs = new MemoryPreferences()) {
  const clock = new FakeClock(Date.UTC(2026, 9, 30, 14, 0));
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  await workspaces.create({ name: "Personal" });
  const i18n = await createI18n();
  const user = userEvent.setup();
  render(<I18nextProvider i18n={i18n}><App services={{ workspaces, clock }} preferences={prefs} /></I18nextProvider>);
  const side = await screen.findByRole("complementary", { name: "Barra lateral" });
  await within(side).findByRole("button", { name: "Nueva página" });
  return { user, prefs, side };
}

describe("ajustes en la aplicación", () => {
  it("la barra lateral abre los ajustes", async () => {
    const { user } = await mount();
    await user.click(screen.getByRole("button", { name: "Ajustes" }));
    expect(await screen.findByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Tema" })).toBeInTheDocument();
  });
  it("los ajustes se abren como barra lateral modal sobre la página y se cierran con Escape o con Cerrar", async () => {
    const { user, side } = await mount();
    const button = screen.getByRole("button", { name: "Ajustes" });
    await user.click(button);
    const panel = await screen.findByRole("dialog", { name: "Ajustes" });
    expect(panel).toHaveAttribute("data-drawer");
    expect(document.querySelector("[data-drawer-overlay]")).not.toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ajustes" })).toBeNull());
    expect(button).toHaveFocus();
    expect(within(side).getByRole("button", { name: "Nueva página" })).toBeInTheDocument();
    await user.click(button);
    await user.click(within(await screen.findByRole("dialog", { name: "Ajustes" })).getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ajustes" })).toBeNull());
  });
});

describe("diccionarios en los ajustes (spec 018)", () => {
  async function openDictionaries(withPage: boolean) {
    const clock = new FakeClock(Date.UTC(2026, 9, 30, 14, 0));
    const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const created = await workspaces.create({ name: "Facultad" });
    const opened = created.ok ? await workspaces.open(created.value.id) : created;
    if (!opened.ok) throw new Error(opened.error.message);
    const { store } = opened.value;
    await saveWorkspaceWords(store, ["kernel"]);
    if (withPage) {
      const page = await new PageService(store, clock).create({ title: "Procesos" });
      if (!page.ok) throw new Error(page.error.message);
      await new PagesRepo(store, clock).setProps(page.value.id, { style: { spellIgnoredWords: ["semáforo"] } });
    }
    const personal = new PersonalDictionary(new MemoryPersonalStore());
    await personal.add("tauri");
    const i18n = await createI18n();
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <SpellcheckProvider value={{ engine: new FakeEngine({}), personal, settings: () => DEFAULT_SPELL_SETTINGS }}>
          <App services={{ workspaces, clock }} preferences={new MemoryPreferences()} />
        </SpellcheckProvider>
      </I18nextProvider>);
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await within(side).findByRole("button", { name: "Nueva página" });
    if (withPage) await user.click(await screen.findByRole("treeitem", { name: "Procesos" }));
    await user.click(screen.getByRole("button", { name: "Ajustes" }));
    const panel = within(await screen.findByRole("region", { name: "Diccionario personal" }));
    const show = (tab: RegExp) => user.click(panel.getByRole("tab", { name: tab }));
    return { panel, show, user, store };
  }

  it("con una página y un espacio abiertos muestra el nombre y las palabras de cada uno, y edita las suyas", async () => {
    const { panel, show, user, store } = await openDictionaries(true);
    expect(panel.getByText("tauri")).toBeInTheDocument();
    await show(/^Página/);
    expect(panel.getByText("Página: Procesos")).toBeInTheDocument();
    expect(panel.getByText("semáforo")).toBeInTheDocument();
    await show(/^Espacio/);
    expect(panel.getByText("Espacio: Facultad")).toBeInTheDocument();
    await user.click(panel.getByRole("button", { name: "Quitar «kernel»" }));
    await waitFor(async () => expect(await loadWorkspaceWords(store)).toEqual([]));
  });
  it("sin página abierta, la pestaña Página pide abrir una; la del espacio sigue", async () => {
    const { panel, show } = await openDictionaries(false);
    await show(/^Página/);
    expect(panel.getByText("Abre una página para ver sus palabras.")).toBeInTheDocument();
    await show(/^Espacio/);
    expect(panel.getByText("kernel")).toBeInTheDocument();
  });
});

describe("cambio de idioma", () => {
  it("cambiar el idioma no saca de la pantalla de ajustes ni reabre el espacio", async () => {
    const { user } = await mount();
    await user.click(screen.getByRole("button", { name: "Ajustes" }));
    await choose(user, await screen.findByLabelText("Idioma"), "en");
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
  });
});

describe("atajos globales", () => {
  it("el atajo de «Crear página» crea una página", async () => {
    const { user } = await mount();
    expect(screen.queryAllByRole("treeitem")).toHaveLength(0);
    await user.keyboard("{Control>}{Alt>}n{/Alt}{/Control}");
    await waitFor(() => expect(screen.getAllByRole("treeitem")).toHaveLength(1));
  });
  it("respeta un atajo reasignado", async () => {
    const prefs = new MemoryPreferences();
    saveBindings(prefs, { ...loadBindings(prefs), "page.new": "Mod+Alt+J" });
    const { user } = await mount(prefs);
    await user.keyboard("{Control>}{Alt>}n{/Alt}{/Control}");
    expect(screen.queryAllByRole("treeitem")).toHaveLength(0);
    await user.keyboard("{Control>}{Alt>}j{/Alt}{/Control}");
    await waitFor(() => expect(screen.getAllByRole("treeitem")).toHaveLength(1));
  });
  it("el atajo de tema alterna claro/oscuro", async () => {
    const { user, prefs } = await mount();
    await user.keyboard("{Control>}{Alt>}t{/Alt}{/Control}");
    await waitFor(() => expect(prefs.get("theme")).toMatch(/^(light|dark)$/));
  });
  it("no se dispara mientras se reasigna un atajo en ajustes", async () => {
    const { user } = await mount();
    await user.click(screen.getByRole("button", { name: "Ajustes" }));
    await user.click(await screen.findByRole("button", { name: "Cambiar atajo de Crear página" }));
    await user.keyboard("{Control>}{Alt>}t{/Alt}{/Control}");
    expect(screen.queryAllByRole("treeitem")).toHaveLength(0);
  });
});
