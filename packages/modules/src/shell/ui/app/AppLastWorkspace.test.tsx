// Al abrir la app vuelve el espacio de trabajo que se estaba usando (no siempre el predeterminado).
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock } from "@vnote/shared";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { LocalStoragePreferences, MemoryPreferences } from "@vnote/modules/settings/ui";
import { App } from "./App";

async function boot(workspaces: WorkspaceManager, preferences: MemoryPreferences) {
  const i18n = await createI18n();
  return render(<I18nextProvider i18n={i18n}><App services={{ workspaces, clock: new FakeClock(Date.UTC(2026, 9, 30)) }} preferences={preferences} /></I18nextProvider>);
}
const current = (name: string) => screen.findByRole("button", { name: `Espacio activo: ${name}` });

describe("último espacio de trabajo", () => {
  it("al reabrir la app aparece el espacio que se estaba usando", async () => {
    const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1));
    await workspaces.create({ name: "Personal" });
    const second = await workspaces.create({ name: "Trabajo" });
    if (!second.ok) throw new Error("x");
    const preferences = new MemoryPreferences();

    const first = await boot(workspaces, preferences);
    await current("Personal"); // sin historial abre el predeterminado
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Espacio activo/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Gestionar espacios" }));
    await user.click(await screen.findByRole("button", { name: "Abrir Trabajo" }));
    await current("Trabajo");
    first.unmount();

    await boot(workspaces, preferences); // «cerrar y abrir»
    expect(await current("Trabajo")).toBeInTheDocument();
    expect(preferences.get("lastWorkspace")).toBe(second.value.id);
  });
  it("si el espacio guardado ya no existe abre el predeterminado", async () => {
    const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1));
    await workspaces.create({ name: "Personal" });
    const preferences = new MemoryPreferences();
    preferences.set("lastWorkspace", "ya-no-existe");
    await boot(workspaces, preferences);
    expect(await current("Personal")).toBeInTheDocument();
  });
  it("con localStorage real (como en la app) también se conserva entre aperturas", async () => {
    localStorage.clear();
    const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(1));
    await workspaces.create({ name: "Guía" });
    const work = await workspaces.create({ name: "Trabajo" });
    if (!work.ok) throw new Error("x");
    const first = await boot(workspaces, new LocalStoragePreferences() as unknown as MemoryPreferences);
    await current("Guía");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Espacio activo/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Gestionar espacios" }));
    await user.click(await screen.findByRole("button", { name: "Abrir Trabajo" }));
    await current("Trabajo");
    first.unmount();
    expect(localStorage.getItem("vnote:lastWorkspace")).toBe(work.value.id);
    await boot(workspaces, new LocalStoragePreferences() as unknown as MemoryPreferences);
    expect(await current("Trabajo")).toBeInTheDocument();
  });
});
