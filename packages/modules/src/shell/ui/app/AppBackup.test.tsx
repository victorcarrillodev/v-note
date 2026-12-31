// Integración del respaldo y la restauración en la aplicación (T-204, T-208, T-218, T-220; RF-19): vistas, ticks y avisos de la web.
import { describe, it, expect } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock, MemoryKeychain } from "@vnote/shared";
import { MemoryAssetStore, type AssetStore } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { BackupService, GitHubTokenStore, RestoreSource } from "@vnote/modules/backup";
import { FakeGithub } from "@vnote/modules/backup/testing";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { MemoryPreferences } from "@vnote/modules/settings/ui";
import { App } from "./App";

async function mount(opts: { platform?: "desktop" | "web"; existing?: boolean } = {}) {
  const gh = new FakeGithub();
  const clock = new FakeClock(Date.UTC(2026, 9, 30, 14, 0));
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  if (opts.existing !== false) await workspaces.create({ name: "Personal" });
  const keychain = new MemoryKeychain();
  const assets = new Map<string, AssetStore>();
  const assetsFor = (l: string) => { if (!assets.has(l)) assets.set(l, new MemoryAssetStore()); return assets.get(l)!; };
  const tickers = new Set<() => void>();
  const createService = (ws: { id: string; name: string; location: string }, store: ConstructorParameters<typeof BackupService>[0]["store"]) => new BackupService({ store, assets: assetsFor(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: gh.fetch });
  const i18n = await createI18n();
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <App
        services={{
          workspaces, clock,
          backup: {
            platform: opts.platform ?? "desktop",
            assetsFor,
            createService: (ws, store) => createService(ws, store),
            createRestoreSource: () => new RestoreSource({ fetch: gh.fetch }),
            onTick: (cb) => { tickers.add(cb); return () => tickers.delete(cb); },
          },
        }}
        preferences={new MemoryPreferences()}
      />
    </I18nextProvider>,
  );
  return { gh, user, workspaces, clock, createService, tick: async () => { for (const t of [...tickers]) t(); await Promise.resolve(); } };
}
// El panel por espacio se retiró (spec 013, T-005); el respaldo periódico heredado se conecta por la API del servicio.
const connectBackup = async ({ gh, workspaces, createService }: Awaited<ReturnType<typeof mount>>) => {
  const list = await workspaces.list();
  if (!list.ok) throw new Error("list");
  const opened = await workspaces.open(list.value[0]!.id);
  if (!opened.ok) throw new Error("open");
  const r = await createService(opened.value.workspace, opened.value.store).connect({ token: gh.token, owner: "yo", repo: "respaldo" });
  expect(r.ok).toBe(true);
};

describe("respaldo en la aplicación", () => {
  it("conectado, el tic ejecuta el respaldo cuando vence (RF-15)", async () => {
    const m = await mount();
    const { gh, tick } = m;
    await screen.findByRole("button", { name: "Respaldo" });
    await connectBackup(m);
    expect(gh.headSha()).toBeNull();
    await tick();
    await waitFor(() => expect(gh.headSha()).not.toBeNull());
  });
  it("un tic sin respaldo configurado no hace nada ni falla", async () => {
    const { gh, tick } = await mount();
    await screen.findByRole("button", { name: "Respaldo" });
    await tick();
    expect(gh.requests).toEqual([]);
  });
});

describe("restauración en la aplicación", () => {
  it("con espacios existentes hay un acceso «Restaurar desde GitHub»", async () => {
    const { user } = await mount();
    await user.click(await screen.findByRole("button", { name: "Restaurar desde GitHub" }));
    expect(await screen.findByRole("heading", { name: "Restaurar desde GitHub" })).toBeInTheDocument();
  });
  it("primer inicio sin espacios: la pantalla inicial ofrece conectar con la nube y GitHub (equipo nuevo)", async () => {
    const { user } = await mount({ existing: false });
    expect(await screen.findByRole("heading", { name: "Tu cuaderno de notas, solo tuyo" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Conectar con la nube/i }));
    await user.click(screen.getByText(/Opción avanzada para desarrolladores/i));
    await user.click(screen.getByRole("button", { name: /GitHub/i }));
    expect(await screen.findByLabelText("Token de GitHub")).toBeInTheDocument();
  });
  it("cancelar la restauración vuelve a donde se estaba", async () => {
    const { user } = await mount();
    await user.click(await screen.findByRole("button", { name: "Restaurar desde GitHub" }));
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    expect(await within(side).findByRole("button", { name: "Nueva página" })).toBeInTheDocument();
  });
});

// T-221: recorrido completo a través de la interfaz contra el servidor GitHub falso (respaldo y luego restauración como espacio nuevo).
describe("respaldo y restauración de extremo a extremo (T-221; RF-15, RF-17)", () => {
  it("crea una página, la respalda, y la restaura como espacio nuevo con la misma página", async () => {
    const m = await mount();
    const { user, gh, tick, workspaces } = m;
    const side = await screen.findByRole("complementary", { name: "Barra lateral" });
    await user.click(await within(side).findByRole("button", { name: "Nueva página" }));
    const title = await screen.findByLabelText("Título de la página");
    await user.type(title, "Receta de mole{Enter}");
    await waitFor(() => expect(screen.getAllByRole("treeitem", { name: "Receta de mole" }).length).toBeGreaterThan(0));

    await connectBackup(m);
    await tick();
    await waitFor(() => expect(gh.headSha()).not.toBeNull());
    const files = [...gh.trees.get(gh.commits.get(gh.headSha()!)!.tree)!.keys()];
    expect(files.some((f) => f.startsWith("pages/") && f.includes("receta-de-mole"))).toBe(true);

    await user.click(await screen.findByRole("button", { name: "Restaurar desde GitHub" }));
    await user.type(await screen.findByLabelText("Token de GitHub"), gh.token);
    await user.type(screen.getByLabelText("Propietario"), "yo");
    await user.type(screen.getByLabelText("Repositorio"), "respaldo");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    await user.click(await screen.findByRole("radio"));
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    const name = await screen.findByLabelText("Nombre del espacio nuevo");
    await user.clear(name);
    await user.type(name, "Restaurado");
    await user.click(screen.getByRole("button", { name: "Restaurar" }));

    expect(await screen.findByRole("treeitem", { name: "Receta de mole" })).toBeInTheDocument();
    const list = await workspaces.list();
    expect(list.ok && list.value.map((w) => w.name).sort()).toEqual(["Personal", "Restaurado"]);
    expect(await within(side).findByText("Restaurado")).toBeInTheDocument(); // el espacio abierto es el restaurado
  });
});
