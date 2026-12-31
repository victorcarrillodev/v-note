// T-104/T-105 (prueba primero): la aplicación compuesta funciona de punta a punta con puertos en memoria.
import { brand } from "@vnote/shared";
import { describe, it, expect } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock } from "@vnote/shared";
import { type AssetStore } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { seedGuideWorkspace } from "@vnote/modules/guide/ui";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { MemoryPreferences } from "@vnote/modules/settings/ui";
import { App } from "./App";

async function mount(opts: { existing?: string[]; lng?: string } = {}) {
  const clock = new FakeClock(1_000);
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  for (const n of opts.existing ?? []) await workspaces.create({ name: n });
  const i18n = await createI18n(opts.lng);
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <App services={{ workspaces, clock }} preferences={new MemoryPreferences()} renderPageBody={(id) => <p data-testid="body">cuerpo de {id.slice(0, 4)}</p>} />
    </I18nextProvider>,
  );
  return { workspaces, user, clock };
}

describe("App", () => {
  it("primer inicio sin espacios: ofrece elegir almacenamiento y abre la bienvenida con «Introducción rápida» y el recorrido", async () => {
    const { user } = await mount();
    expect(await screen.findByRole("heading", { name: "Tu cuaderno de notas, solo tuyo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Guardar solo en este equipo/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Conectar con la nube/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Guardar solo en este equipo/i }));
    // Se abre el Espacio de Bienvenida en «Introducción rápida» con el recorrido interactivo Spotlight.
    expect(await screen.findByRole("region", { name: `Primeros pasos en ${brand.name}` })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Omitir" }));
    expect(screen.getAllByRole("button", { name: /Introducción rápida/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("button", { name: /Guía completa a detalle/i }).length).toBeGreaterThanOrEqual(1);
  });
  it("primer inicio: además del espacio personal «Mis apuntes» con ejemplos, crea la guía con 2 páginas raíz", async () => {
    const { user, workspaces } = await mount();
    await user.click(await screen.findByRole("button", { name: /Guardar solo en este equipo/i }));
    await screen.findByRole("region", { name: `Primeros pasos en ${brand.name}` });
    await waitFor(async () => { const l = await workspaces.list(); expect(l.ok && l.value.length).toBe(2); });
    const list = await workspaces.list();
    const all = list.ok ? list.value : [];
    expect(all.map((w) => w.name).sort()).toEqual(["Guía de la app", "Mis apuntes"]);
    const personal = all.find((w) => w.name === "Mis apuntes")!;
    expect(personal.isCaptureDefault).toBe(true); // la captura rápida va al espacio personal
    const personalOpen = await workspaces.open(personal.id);
    const starterRows = personalOpen.ok ? await personalOpen.value.store.query<{ title: string }>("SELECT title FROM pages WHERE deleted_at IS NULL") : [];
    expect(starterRows.map((x) => x.title)).toEqual(expect.arrayContaining(["Apuntes de ejemplo", "Lista de pendientes"]));
    const guide = await workspaces.open(all.find((w) => w.name === "Guía de la app")!.id);
    const roots = guide.ok ? await guide.value.store.query<{ title: string }>("SELECT title FROM pages WHERE parent_id IS NULL AND deleted_at IS NULL") : [];
    expect(roots.map((x) => x.title)).toEqual(["Introducción rápida", "Guía completa a detalle"]);
    const titles = guide.ok ? await guide.value.store.query<{ title: string }>("SELECT title FROM pages WHERE deleted_at IS NULL") : [];
    expect(titles.map((x) => x.title)).toEqual(expect.arrayContaining(["Introducción rápida", "Guía completa a detalle", "Empieza aquí", "El editor de bloques", "Estudio y código"]));
  });
  it("con un espacio existente no vuelve a crear la guía", async () => {
    const { workspaces } = await mount({ existing: ["Personal"] });
    await screen.findByText(/aún no hay páginas/i);
    const l = await workspaces.list();
    expect(l.ok && l.value.map((w) => w.name)).toEqual(["Personal"]);
  });
  it("quien ya tenía espacios puede abrir la guía desde la paleta: se crea una vez y después solo se abre", async () => {
    const { user, workspaces } = await mount({ existing: ["Personal"] });
    await screen.findByText(/aún no hay páginas/i);
    for (let i = 0; i < 2; i++) {
      await user.keyboard("{Control>}k{/Control}");
      await user.click(await screen.findByRole("option", { name: "Abrir la guía de bienvenida" }));
      await waitFor(async () => { const l = await workspaces.list(); expect(l.ok && l.value.some((w) => w.name === "Guía de la app")).toBe(true); });
    }
    const l = await workspaces.list();
    expect(l.ok && l.value.filter((w) => w.name === "Guía de la app")).toHaveLength(1);
  });
  it("con un espacio existente lo abre directamente", async () => {
    await mount({ existing: ["Personal"] });
    expect(await screen.findByRole("complementary", { name: "Barra lateral" })).toBeInTheDocument();
    expect(await screen.findByText(/aún no hay páginas/i)).toBeInTheDocument();
  });
  it("crear una página abre su encabezado y el cuerpo inyectado por el cascarón", async () => {
    const { user } = await mount({ existing: ["Personal"] });
    const sidebar = await screen.findByRole("complementary", { name: "Barra lateral" });
    await user.click(within(sidebar).getByRole("button", { name: "Nueva página" }));
    expect(await screen.findByRole("textbox", { name: "Título de la página" })).toBeInTheDocument();
    expect(await screen.findByTestId("body")).toHaveTextContent(/cuerpo de/);
  });
  it("sin página abierta el área principal queda vacía de contenido", async () => {
    await mount({ existing: ["Personal"] });
    await screen.findByText(/aún no hay páginas/i);
    expect(screen.queryByRole("textbox", { name: "Título de la página" })).toBeNull();
  });
  it("sin página abierta el área principal invita a elegir o crear una página, y su botón crea y abre una", async () => {
    const { user } = await mount({ existing: ["Personal"] });
    const main = await screen.findByRole("main");
    expect(await within(main).findByRole("heading", { name: "Personal" })).toBeInTheDocument();
    await user.click(within(main).getByRole("button", { name: "Nueva página" }));
    expect(await screen.findByRole("textbox", { name: "Título de la página" })).toBeInTheDocument();
    expect(within(main).queryByRole("heading", { name: "Personal" })).toBeNull();
  });
  it("navega a la papelera y de vuelta", async () => {
    const { user } = await mount({ existing: ["Personal"] });
    await user.click(await screen.findByRole("button", { name: "Papelera" }));
    expect(await screen.findByText("La papelera está vacía.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Nueva página" }));
    expect(await screen.findByRole("textbox", { name: "Título de la página" })).toBeInTheDocument();
  });
  it("un botón lleva a la gestión de espacios y se puede cambiar de espacio", async () => {
    const { user } = await mount({ existing: ["Personal", "Trabajo"] });
    await user.click(await screen.findByRole("button", { name: /Espacio activo/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Gestionar espacios" }));
    await user.click(await screen.findByRole("button", { name: "Abrir Trabajo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Espacio activo: Trabajo" })).toBeInTheDocument());
  });
  it("si un espacio no se puede abrir muestra el error sin quedarse en blanco", async () => {
    const clock = new FakeClock(1);
    const storage = new MemoryWorkspaceStorage();
    const workspaces = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
    const w = await workspaces.create({ name: "Externo", location: "/mnt/usb/x" });
    storage.missing.add("/mnt/usb/x");
    const fresh = new WorkspaceManager((workspaces as unknown as { config: MemoryConfigStore }).config, storage, clock);
    const i18n = await createI18n();
    render(<I18nextProvider i18n={i18n}><App services={{ workspaces: fresh, clock }} preferences={new MemoryPreferences()} /></I18nextProvider>);
    expect(await screen.findByRole("alert")).toHaveTextContent("La ubicación de datos de este espacio no está disponible");
    expect(w.ok).toBe(true);
    expect(screen.getByRole("heading", { name: "Espacios de trabajo" })).toBeInTheDocument();
  });

  it("si la siembra de la guía falla a medias, no deja un espacio vacío registrado", async () => {
    const clock = new FakeClock(1_000);
    const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const broken: AssetStore = { put: () => Promise.reject(new Error("disco lleno")), get: async () => null, has: async () => false, delete: async () => {}, list: async () => [] };
    const r = await seedGuideWorkspace({ workspaces, clock, lang: "es", name: "Guía de la app", assetsFor: () => broken, loadShots: async () => ({ "01-espacios": { hash: "h1", bytes: new Uint8Array([1]) } }) });
    expect(r.ok).toBe(false);
    const list = await workspaces.list();
    expect(list.ok && list.value).toEqual([]);
  });
});
