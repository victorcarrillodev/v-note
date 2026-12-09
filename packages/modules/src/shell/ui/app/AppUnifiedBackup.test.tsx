// Integración del respaldo unificado en la aplicación: respaldar todos los espacios en una carpeta y restaurarlos como espacios nuevos.
import { describe, it, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { FakeClock, MemoryKeychain } from "@vnote/shared";
import { DocStore, MemoryAssetStore, PageService, fromYjs, type AssetStore, type SqlStore } from "@vnote/modules/content";
import { appendTextUpdate, para, updateFor } from "@vnote/modules/content/testing/builders";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { AppBackupService, BackupService, GitHubTokenStore, LocalFolderDestination, RestoreSource, type FolderSyncPort } from "@vnote/modules/backup";
import { saveUnifiedConfig } from "@vnote/modules/backup/ui";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { MemoryPreferences } from "@vnote/modules/settings/ui";
import { App } from "./App";

async function mount() {
  const clock = new FakeClock(Date.UTC(2026, 10, 27, 12, 0));
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  await workspaces.create({ name: "Personal" });
  await workspaces.create({ name: "Estudio" });
  const assets = new Map<string, AssetStore>();
  const assetsFor = (l: string) => { if (!assets.has(l)) assets.set(l, new MemoryAssetStore()); return assets.get(l)!; };
  const disk = new Map<string, Uint8Array>();
  const writes: string[] = [];
  const folderPort = (path: string): FolderSyncPort => ({
    label: path,
    readFile: async (p) => disk.get(p) ?? null,
    writeFile: async (p, b) => { writes.push(p); disk.set(p, b); },
    removeFile: async (p) => { disk.delete(p); },
    listFiles: async () => [...disk.keys()],
  });
  const keychain = new MemoryKeychain();
  const noNet = (async () => { throw new Error("sin red"); }) as never;
  const i18n = await createI18n();
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={i18n}>
      <App
        services={{
          workspaces, clock,
          backup: { platform: "desktop", assetsFor, createService: (ws, store) => new BackupService({ store, assets: assetsFor(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }), createRestoreSource: () => new RestoreSource({ fetch: noNet }), onTick: () => () => {} },
          unifiedBackup: { keychain, fetch: noNet, folderPort, pickFolder: async () => "/respaldo" },
          pickFolder: async () => "/respaldo",
        }}
        preferences={new MemoryPreferences()}
      />
    </I18nextProvider>,
  );
  return { user, workspaces, disk, writes, clock };
}

describe("respaldo unificado en la aplicación", () => {
  it("respalda todos los espacios en la carpeta elegida y no reescribe si nada cambió", async () => {
    const { user, workspaces, disk, writes, clock } = await mount();
    await user.click(await screen.findByRole("button", { name: "Respaldo" }));
    await user.click(await screen.findByRole("button", { name: "Elegir carpeta" }));
    await screen.findAllByText("/respaldo");
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    await waitFor(() => expect(disk.has("backup-manifest.json")).toBe(true), { timeout: 15_000 });
    const ids = (await workspaces.list()) as { ok: true; value: { id: string }[] };
    for (const w of ids.value) expect([...disk.keys()].some((k) => k.startsWith(`workspaces/${w.id}/`))).toBe(true);
    expect(disk.has("app/workspaces.json")).toBe(true);

    // El segundo respaldo cuenta solo si de verdad terminó: con el reloj adelantado cambia la hora del último respaldo.
    await waitFor(() => expect(screen.getByRole("button", { name: "Respaldar ahora" })).toBeEnabled(), { timeout: 15_000 });
    const before = (await screen.findByText(/Último respaldo/)).textContent;
    writes.length = 0;
    clock.set(Date.UTC(2026, 10, 28, 12, 0));
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    await waitFor(() => expect(screen.getByText(/Último respaldo/).textContent).not.toBe(before), { timeout: 15_000 });
    expect(writes).toEqual([]);
  }, 30_000);

  it("restaurar todo actualiza los espacios existentes in-place sin leyenda «(restaurado)» ni duplicados", async () => {
    const { user, workspaces } = await mount();
    await user.click(await screen.findByRole("button", { name: "Respaldo" }));
    await user.click(await screen.findByRole("button", { name: "Elegir carpeta" }));
    await screen.findAllByText("/respaldo");
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Respaldar ahora" })).toBeEnabled(), { timeout: 15_000 });
    await user.click(screen.getByRole("button", { name: "Restaurar todo" }));
    await user.click(await screen.findByRole("button", { name: "Restaurar" }));
    expect(await screen.findByText("Se restauraron 2 espacios.", {}, { timeout: 15_000 })).toBeInTheDocument();
    const list = (await workspaces.list()) as { ok: true; value: { name: string }[] };
    expect(list.value.map((w) => w.name).sort()).toEqual(["Estudio", "Personal"]);
  }, 30_000);

  it("en una PC nueva sin espacios permite abrir el panel unificado desde la bienvenida y sincronizar sin crear espacios basura", async () => {
    const clock = new FakeClock(Date.UTC(2026, 11, 8, 12, 0));
    const sharedDisk = new Map<string, Uint8Array>();
    const folderPort = (path: string): FolderSyncPort => ({
      label: path,
      readFile: async (p) => sharedDisk.get(p) ?? null,
      writeFile: async (p, b) => { sharedDisk.set(p, b); },
      removeFile: async (p) => { sharedDisk.delete(p); },
      listFiles: async () => [...sharedDisk.keys()],
    });

    // PC A prepara un espacio "Sistemas" con una página "Kernel" y lo sube al destino compartido
    const wsA = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const createdA = await wsA.create({ name: "Sistemas" });
    if (!createdA.ok) throw new Error("wsA");
    const openA = await wsA.open(createdA.value.id);
    if (!openA.ok) throw new Error("openA");
    await new PageService(openA.value.store, clock).create({ title: "Kernel" });
    const assetsA = new Map<string, AssetStore>();
    const assetsForA = (l: string) => { if (!assetsA.has(l)) assetsA.set(l, new MemoryAssetStore()); return assetsA.get(l)!; };
    await new AppBackupService({ workspaces: wsA, assetsFor: assetsForA, clock }).syncTo(new LocalFolderDestination(folderPort("/drive")));

    // PC B arranca vacía (pantalla de bienvenida, 0 espacios)
    const wsB = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const assetsB = new Map<string, AssetStore>();
    const assetsForB = (l: string) => { if (!assetsB.has(l)) assetsB.set(l, new MemoryAssetStore()); return assetsB.get(l)!; };
    const keychain = new MemoryKeychain();
    const noNet = (async () => { throw new Error("sin red"); }) as never;
    const i18n = await createI18n();
    const user = userEvent.setup();

    render(
      <I18nextProvider i18n={i18n}>
        <App
          services={{
            workspaces: wsB,
            clock,
            backup: { platform: "desktop", assetsFor: assetsForB, createService: (ws, store) => new BackupService({ store, assets: assetsForB(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }), createRestoreSource: () => new RestoreSource({ fetch: noNet }), onTick: () => () => {} },
            unifiedBackup: { keychain, fetch: noNet, folderPort, pickFolder: async () => "/drive" },
            pickFolder: async () => "/drive",
          }}
          preferences={new MemoryPreferences()}
        />
      </I18nextProvider>,
    );

    // Desde la pantalla de bienvenida abre directamente el panel unificado
    await user.click(await screen.findByRole("button", { name: /restaurar/i }));
    await user.click(await screen.findByRole("button", { name: "Elegir carpeta" }));
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));

    // Trae automáticamente el espacio "Sistemas" con su página "Kernel", sin "(restaurado)" y lo abre
    expect(await screen.findByText("Kernel", {}, { timeout: 15_000 })).toBeInTheDocument();
    const listB = await wsB.list();
    expect(listB.ok && listB.value.map((w) => ({ id: w.id, name: w.name }))).toEqual([
      { id: createdA.value.id, name: "Sistemas" },
    ]);
  }, 30_000);

  it("refresca en vivo el árbol y el documento abierto en la PC B cuando la PC A escribe cambios", async () => {
    const clock = new FakeClock(Date.UTC(2026, 11, 8, 15, 0));
    const sharedDisk = new Map<string, Uint8Array>();
    const folderPort = (path: string): FolderSyncPort => ({
      label: path,
      readFile: async (p) => sharedDisk.get(p) ?? null,
      writeFile: async (p, b) => { sharedDisk.set(p, b); },
      removeFile: async (p) => { sharedDisk.delete(p); },
      listFiles: async () => [...sharedDisk.keys()],
    });
    const dest = new LocalFolderDestination(folderPort("/drive"));

    // PC A crea "Sistemas" con la página "Redes" y su texto inicial, y sincroniza
    const wsA = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const createdA = await wsA.create({ name: "Sistemas" });
    if (!createdA.ok) throw new Error("wsA");
    const wsId = createdA.value.id;
    const openA = await wsA.open(wsId);
    if (!openA.ok) throw new Error("openA");
    const svcA = new PageService(openA.value.store, clock);
    const pRedes = await svcA.create({ title: "Redes" });
    if (!pRedes.ok) throw new Error("pRedes");
    await svcA.saveUpdate(pRedes.value.id, updateFor([para("TCP/IP base")]));
    const assetsA = new Map<string, AssetStore>();
    const assetsForA = (l: string) => { if (!assetsA.has(l)) assetsA.set(l, new MemoryAssetStore()); return assetsA.get(l)!; };
    const backupA = new AppBackupService({ workspaces: wsA, assetsFor: assetsForA, clock });
    await backupA.syncTo(dest);

    // PC B arranca ya vinculada al mismo destino con modo continuo activo
    const wsB = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    const assetsB = new Map<string, AssetStore>();
    const assetsForB = (l: string) => { if (!assetsB.has(l)) assetsB.set(l, new MemoryAssetStore()); return assetsB.get(l)!; };
    const prefsB = new MemoryPreferences();
    saveUnifiedConfig(prefsB, { destination: { kind: "local-folder" }, folderPath: "/drive", continuous: true });
    const keychain = new MemoryKeychain();
    const noNet = (async () => { throw new Error("sin red"); }) as never;
    const i18n = await createI18n();
    const user = userEvent.setup();

    function LiveProbe({ pageId, controller }: { pageId: string; controller: { store: SqlStore; onRemotePageUpdated?: (pageId: string, cb: () => void) => () => void } }) {
      const [rev, setRev] = React.useState(0);
      const [body, setBody] = React.useState("");
      React.useEffect(() => controller.onRemotePageUpdated?.(pageId, () => setRev((r) => r + 1)), [controller, pageId]);
      React.useEffect(() => {
        void new DocStore(controller.store, clock).load(pageId).then((d) => {
          if (!d.ok) return;
          const txt = fromYjs(d.value.getXmlFragment("doc"))
            .map((b) => (Array.isArray(b.content) ? b.content.map((i) => (i.type === "text" ? i.text : "")).join("") : ""))
            .join("\n");
          setBody(txt);
        });
      }, [controller, pageId, rev]);
      return <div data-testid="live-page-body">{body}</div>;
    }
    const React = await import("react");

    render(
      <I18nextProvider i18n={i18n}>
        <App
          services={{
            workspaces: wsB,
            clock,
            backup: { platform: "desktop", assetsFor: assetsForB, createService: (ws, store) => new BackupService({ store, assets: assetsForB(ws.location), clock, workspace: { id: ws.id, name: ws.name }, tokens: new GitHubTokenStore(keychain, ws.id), fetch: noNet }), createRestoreSource: () => new RestoreSource({ fetch: noNet }), onTick: () => () => {} },
            unifiedBackup: { keychain, fetch: noNet, folderPort, pickFolder: async () => "/drive" },
            pickFolder: async () => "/drive",
          }}
          preferences={prefsB}
          renderPageBody={(pageId, controller) => <LiveProbe pageId={pageId} controller={controller as never} />}
        />
      </I18nextProvider>,
    );

    // Al arrancar con modo continuo activo, PC B descarga automáticamente "Sistemas" y muestra "Redes"
    await user.click(await screen.findByText("Redes", {}, { timeout: 15_000 }));
    await waitFor(() => expect(screen.getByTestId("live-page-body")).toHaveTextContent("TCP/IP base"));

    // Ahora PC A escribe en "Redes" y crea una nueva página "DNS", y sincroniza al destino compartido
    clock.advance(10_000);
    const docA = await new DocStore(openA.value.store, clock).load(pRedes.value.id);
    if (!docA.ok) throw new Error("docA");
    await svcA.saveUpdate(pRedes.value.id, appendTextUpdate(docA.value, " + HTTP/3"));
    await svcA.create({ title: "DNS" });
    backupA.invalidateWorkspace(wsId);
    await backupA.syncTo(dest);

    // Al volver a enfocar la ventana en PC B, revisa cambios remotos y actualiza tanto el árbol ("DNS") como la página abierta ("+ HTTP/3")
    clock.advance(10_000);
    window.dispatchEvent(new Event("focus"));

    expect(await screen.findByText("DNS", {}, { timeout: 15_000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("live-page-body")).toHaveTextContent("TCP/IP base + HTTP/3"), { timeout: 15_000 });
  }, 30_000);
});
