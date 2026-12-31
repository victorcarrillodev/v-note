// La paleta de comandos en la aplicación (RF-5): atajo, apertura de páginas y acciones.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock, MemoryKeychain } from "@vnote/shared";
import { MemoryAssetStore, type AssetStore } from "@vnote/modules/content";
import { BackupService, GitHubTokenStore, RestoreSource, UnifiedBackupController, type FolderSyncPort } from "@vnote/modules/backup";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { MemoryPreferences } from "@vnote/modules/settings/ui";
import { App } from "./App";

async function mount(opts: { withUnifiedBackup?: boolean } = {}) {
  const clock = new FakeClock(Date.UTC(2026, 9, 30, 14, 0));
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  await workspaces.create({ name: "Personal" });
  const i18n = await createI18n();
  const user = userEvent.setup();
  const prefs = new MemoryPreferences();
  const assets = new Map<string, AssetStore>();
  const assetsFor = (l: string) => { if (!assets.has(l)) assets.set(l, new MemoryAssetStore()); return assets.get(l)!; };
  const disk = new Map<string, Uint8Array>();
  const folderPort = (path: string): FolderSyncPort => ({
    label: path,
    readFile: async (p) => disk.get(p) ?? null,
    writeFile: async (p, b) => { disk.set(p, b); },
    removeFile: async (p) => { disk.delete(p); },
    listFiles: async () => [...disk.keys()],
  });
  const keychain = new MemoryKeychain();
  const noNet = (async () => { throw new Error("sin red"); }) as never;

  render(
    <I18nextProvider i18n={i18n}>
      <App
        services={{
          workspaces,
          clock,
          ...(opts.withUnifiedBackup
            ? {
                backup: {
                  platform: "desktop",
                  assetsFor,
                  createService: (ws, store) => new BackupService({ store, assets: assetsFor(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }),
                  createRestoreSource: () => new RestoreSource({ fetch: noNet }),
                  onTick: () => () => {},
                },
                unifiedBackup: {
                  keychain,
                  fetch: noNet,
                  folderPort,
                  pickFolder: async () => "/respaldo",
                },
              }
            : {}),
        }}
        preferences={prefs}
      />
    </I18nextProvider>,
  );
  const side = await screen.findByRole("complementary", { name: "Barra lateral" });
  await within(side).findByRole("button", { name: "Nueva página" });
  return { user, prefs, side };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("paleta en la aplicación", () => {
  it("Ctrl+K abre la paleta y Esc la cierra", async () => {
    const { user } = await mount();
    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("dialog", { name: "Paleta de comandos" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("la acción «Crear página» de la paleta crea una página", async () => {
    const { user } = await mount();
    await user.keyboard("{Control>}k{/Control}");
    await user.click(await screen.findByRole("option", { name: "Crear página" }));
    await waitFor(() => expect(screen.getAllByRole("treeitem")).toHaveLength(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("la acción «Cambiar tema» de la paleta alterna el tema", async () => {
    const { user, prefs } = await mount();
    await user.keyboard("{Control>}k{/Control}");
    await user.click(await screen.findByRole("option", { name: "Cambiar tema" }));
    await waitFor(() => expect(prefs.get("theme")).toMatch(/^(light|dark)$/));
  });
  it("buscar y elegir una página la abre", async () => {
    const { user, side } = await mount();
    await user.click(within(side).getByRole("button", { name: "Nueva página" }));
    await user.type(await screen.findByLabelText("Título de la página"), "Presupuesto{Enter}");
    await user.click(within(side).getByRole("button", { name: "Nueva página" }));
    await waitFor(() => expect((screen.getByLabelText("Título de la página") as HTMLInputElement).value).toBe(""));
    await user.keyboard("{Control>}k{/Control}");
    await user.type(await screen.findByPlaceholderText(/Busca páginas/), "presu");
    await user.click(await screen.findByRole("option", { name: /Presupuesto/ }));
    await waitFor(() => expect((screen.getByLabelText("Título de la página") as HTMLInputElement).value).toBe("Presupuesto"));
  });
  it("T-076: cuando unified existe, registra «Sincronizar ahora» y dispara unified.syncNow()", async () => {
    const syncSpy = vi.spyOn(UnifiedBackupController.prototype, "syncNow");
    const { user } = await mount({ withUnifiedBackup: true });
    await user.keyboard("{Control>}k{/Control}");
    const option = await screen.findByRole("option", { name: "Sincronizar ahora" });
    expect(option).toBeInTheDocument();
    await user.click(option);
    await waitFor(() => expect(syncSpy).toHaveBeenCalledTimes(1));
  });
  it("T-076: sin respaldo unificado no registra «Sincronizar ahora»", async () => {
    const { user } = await mount({ withUnifiedBackup: false });
    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("dialog", { name: "Paleta de comandos" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Sincronizar ahora" })).toBeNull();
  });
});
