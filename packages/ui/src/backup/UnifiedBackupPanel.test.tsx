import { describe, it, expect, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryKeychain } from "@vnote/core";
import { renderWithI18n } from "../../tests/renderWithI18n";
import { MemoryPreferences } from "../theme/theme";
import { UnifiedBackupPanel } from "./UnifiedBackupPanel";
import { loadUnifiedConfig, saveUnifiedConfig } from "./unifiedConfig";

function fakeController() {
  let status = { state: "idle" as const, lastSyncAt: null as number | null };
  const listeners = new Set<(s: typeof status) => void>();
  return {
    status: () => status,
    onStatus: (cb: (s: typeof status) => void) => { listeners.add(cb); return () => void listeners.delete(cb); },
    syncNow: vi.fn(async () => ({ status: "unchanged" as const, manifest: null })),
    setContinuous: vi.fn(),
    destinationChanged: vi.fn(),
  };
}

async function setup(over: Partial<React.ComponentProps<typeof UnifiedBackupPanel>> = {}) {
  const user = userEvent.setup();
  const controller = fakeController();
  const prefs = new MemoryPreferences();
  const keychain = new MemoryKeychain();
  const onRestoreAll = vi.fn();
  const r = await renderWithI18n(
    <UnifiedBackupPanel controller={controller as never} preferences={prefs} keychain={keychain} fetch={(async () => ({})) as never}
      pickFolder={async () => "/home/u/Respaldo"} oauth={{ redirectUri: "http://127.0.0.1:1/cb", authorize: async () => "" }} onRestoreAll={onRestoreAll} {...over} />,
  );
  return { user, controller, prefs, keychain, onRestoreAll, ...r };
}

describe("UnifiedBackupPanel", () => {
  it("elige carpeta local con el diálogo nativo y la recuerda", async () => {
    const { user, prefs } = await setup();
    await user.click(screen.getByRole("button", { name: "Elegir carpeta" }));
    expect((await screen.findAllByText("/home/u/Respaldo")).length).toBeGreaterThanOrEqual(1);
    expect(loadUnifiedConfig(prefs).folderPath).toBe("/home/u/Respaldo");
  });

  it("GitHub: guarda el token en el llavero (no en las preferencias) y el repositorio en la configuración", async () => {
    const { user, prefs, keychain, controller } = await setup();
    await user.click(screen.getByRole("radio", { name: "GitHub" }));
    await user.type(screen.getByLabelText("Token de GitHub"), "ghp_secreto");
    await user.type(screen.getByLabelText("Propietario"), "yo");
    await user.type(screen.getByLabelText("Repositorio"), "notas");
    await user.click(screen.getByRole("button", { name: "Guardar destino" }));
    await waitFor(async () => expect(await keychain.get("github:backup")).toBe("ghp_secreto"));
    expect(JSON.stringify(prefs.get("backup_unified"))).not.toContain("ghp_secreto");
    expect(loadUnifiedConfig(prefs).destination).toEqual({ kind: "github", owner: "yo", repo: "notas" });
    expect(controller.destinationChanged).toHaveBeenCalled();
    expect((screen.getByLabelText("Token de GitHub") as HTMLInputElement).value).toBe("");
  });

  it("«Respaldar ahora» sincroniza y el modo continuo se activa y se recuerda", async () => {
    const { user, controller, prefs } = await setup();
    await user.click(screen.getByRole("button", { name: "Respaldar ahora" }));
    expect(controller.syncNow).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("switch", { name: "Respaldo continuo" }));
    expect(controller.setContinuous).toHaveBeenCalledWith(true);
    expect(loadUnifiedConfig(prefs).continuous).toBe(true);
  });

  it("restaurar todo avisa a la aplicación", async () => {
    const { user, onRestoreAll } = await setup();
    await user.click(screen.getByRole("button", { name: "Restaurar todo" }));
    expect(onRestoreAll).toHaveBeenCalledTimes(1);
  });

  it("sin puerto OAuth (web) no ofrece Drive ni Dropbox, y sin carpeta nativa no ofrece carpeta local", async () => {
    await setup({ oauth: undefined, pickFolder: undefined });
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.textContent?.trim())).toEqual(["GitHub"]);
  });

  it("si el llavero falla al conectar, muestra el error y no deja el botón bloqueado", async () => {
    const keychain = { get: async () => null, set: async () => { throw new Error("llavero bloqueado"); }, delete: async () => {} };
    const { user } = await setup({ keychain: keychain as never, fetch: (async () => ({ status: 200, headers: { get: () => null }, json: async () => ({ access_token: "A", refresh_token: "R", expires_in: 3600 }), text: async () => "" })) as never, oauth: { redirectUri: "http://127.0.0.1:1/cb", authorize: async (url: string) => `http://127.0.0.1:1/cb?code=c&state=${new URL(url).searchParams.get("state")}` } });
    await user.click(screen.getByRole("radio", { name: "Dropbox" }));
    await user.type(screen.getByLabelText("Client ID de OAuth"), "cid");
    await user.click(screen.getByRole("button", { name: "Guardar destino" }));
    await user.click(screen.getByRole("button", { name: "Conectar cuenta" }));
    expect(await screen.findByText(/llavero bloqueado/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conectar cuenta" })).toBeEnabled();
  });

  it("si el llavero falla al guardar el token de GitHub, avisa y no pierde el formulario", async () => {
    const keychain = { get: async () => null, set: async () => { throw new Error("sin llavero"); }, delete: async () => {} };
    const { user } = await setup({ keychain: keychain as never });
    await user.click(screen.getByRole("radio", { name: "GitHub" }));
    await user.type(screen.getByLabelText("Token de GitHub"), "ghp_x");
    await user.click(screen.getByRole("button", { name: "Guardar destino" }));
    expect(await screen.findByText(/sin llavero/)).toBeInTheDocument();
  });

  it("Google Drive: conecta la cuenta, muestra la identidad y crea la carpeta de respaldo", async () => {
    const f = async (url: string, init?: { method?: string }) => {
      if (url.includes("oauth2.googleapis.com/token")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ access_token: "A", refresh_token: "R", expires_in: 3600 }), text: async () => "" };
      }
      if (url.includes("drive/v3/about")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ user: { displayName: "Ana", emailAddress: "ana@example.com" } }), text: async () => "" };
      }
      if (init?.method === "POST" && url.includes("drive/v3/files")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ id: "f_backup", name: "v-note-backup" }), text: async () => "" };
      }
      if (url.includes("pageSize=1")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ files: [] }), text: async () => "" };
      }
      return { status: 200, headers: { get: () => null }, json: async () => ({ files: [{ id: "f_backup", name: "v-note-backup" }] }), text: async () => "" };
    };
    const { user, prefs } = await setup({
      fetch: f as never,
      oauth: {
        redirectUri: "http://127.0.0.1:1/cb",
        authorize: async (url: string) => `http://127.0.0.1:1/cb?code=c&state=${new URL(url).searchParams.get("state")}`,
      },
    });
    await user.click(screen.getByRole("radio", { name: "Google Drive" }));
    await user.type(screen.getByLabelText("Client ID de OAuth"), "gd_cid");
    await user.click(screen.getByRole("button", { name: "Conectar cuenta" }));
    expect(await screen.findByText(/Conectado como ana@example.com/)).toBeInTheDocument();
    expect(loadUnifiedConfig(prefs).destination).toMatchObject({ kind: "google-drive", folderId: "f_backup", folderName: "v-note-backup", accountLabel: "ana@example.com" });
  });

  it("GitHub Device Flow: conecta con código, guarda token y permite crear repositorio privado", async () => {
    const f = async (url: string, init?: { method?: string; body?: string }) => {
      if (url.endsWith("/login/device/code")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ device_code: "dc", user_code: "WXYZ-1234", verification_uri: "https://github.com/login/device", expires_in: 900, interval: 0 }), text: async () => "" };
      }
      if (url.endsWith("/login/oauth/access_token")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ access_token: "gho_dev" }), text: async () => "" };
      }
      if (url.endsWith("/user")) {
        return { status: 200, headers: { get: () => null }, json: async () => ({ login: "vic", name: "Víctor" }), text: async () => "" };
      }
      if (url.includes("/user/repos") && (!init?.method || init.method === "GET")) {
        return { status: 200, headers: { get: () => null }, json: async () => [], text: async () => "" };
      }
      if (url.endsWith("/user/repos") && init?.method === "POST") {
        return { status: 201, headers: { get: () => null }, json: async () => ({ owner: { login: "vic" }, name: "v-note-backup", full_name: "vic/v-note-backup", private: true }), text: async () => "" };
      }
      return { status: 404, headers: { get: () => null }, json: async () => ({}), text: async () => "" };
    };
    const { user, keychain, prefs } = await setup({ fetch: f as never });
    await user.click(screen.getByRole("radio", { name: "GitHub" }));
    await user.type(screen.getByLabelText("Client ID de GitHub (OAuth)"), "gh_cid");
    await user.click(screen.getByRole("button", { name: "Conectar con GitHub" }));
    expect(await screen.findByText(/Conectado como Víctor \(@vic\)/)).toBeInTheDocument();
    expect(await keychain.get("github:backup")).toBe("gho_dev");
    await user.click(screen.getByRole("button", { name: "Crear repositorio privado" }));
    await waitFor(() => expect(loadUnifiedConfig(prefs).destination).toMatchObject({ kind: "github", owner: "vic", repo: "v-note-backup" }));
  });

  it("pide confirmación antes de desconectar una cuenta conectada", async () => {
    const { user, keychain } = await setup();
    await keychain.set("github:backup", "ghp_tok");
    await user.click(screen.getByRole("radio", { name: "GitHub" }));
    const btn = await screen.findByRole("button", { name: "Desconectar" });
    await user.click(btn);
    expect(await screen.findByText("Desconectar cuenta")).toBeInTheDocument();
    expect(await keychain.get("github:backup")).toBe("ghp_tok");
    await user.click(screen.getAllByRole("button", { name: "Desconectar" }).at(-1)!);
    await waitFor(async () => expect(await keychain.get("github:backup")).toBeNull());
  });
  it("llavero: con Drive conectado lee el llavero solo al montar y no lo relee al cambiar otros ajustes", async () => {
    class CountingKeychain extends MemoryKeychain {
      gets = 0;
      override async get(a: string) { this.gets++; return super.get(a); }
    }
    const keychain = new CountingKeychain();
    await keychain.set("oauth:google-drive", "refresh");
    const prefs = new MemoryPreferences();
    saveUnifiedConfig(prefs, { destination: { kind: "google-drive", clientId: "cid", folderId: "f", accountLabel: "yo@x.com" }, folderPath: null, continuous: false });
    const okFetch = (async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ access_token: "a", expires_in: 3600, files: [] }), text: async () => "" })) as never;
    const { user } = await setup({ keychain, preferences: prefs, fetch: okFetch });
    await screen.findAllByText(/yo@x\.com/);
    await waitFor(() => expect(keychain.gets).toBeGreaterThan(0));
    const afterMount = keychain.gets;
    await user.click(screen.getByRole("switch", { name: "Respaldo continuo" }));
    await user.click(screen.getByRole("switch", { name: "Respaldo continuo" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Respaldo continuo" })).not.toBeChecked());
    for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(keychain.gets).toBe(afterMount);
    expect(loadUnifiedConfig(prefs).continuous).toBe(false);
  });
  it("destinationChanged solo se avisa al cambiar el destino real, no al activar el modo continuo ni al fijar la etiqueta de cuenta", async () => {
    const prefs = new MemoryPreferences();
    saveUnifiedConfig(prefs, { destination: { kind: "google-drive", clientId: "cid", folderId: "f" }, folderPath: null, continuous: false });
    const { user, controller } = await setup({ preferences: prefs });
    await user.click(screen.getByRole("switch", { name: "Respaldo continuo" }));
    expect(controller.destinationChanged).not.toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "GitHub" }));
    expect(controller.destinationChanged).toHaveBeenCalledTimes(1);
  });
  it("cambiar el token de GitHub con el mismo repositorio sí invalida el destino en caché", async () => {
    const prefs = new MemoryPreferences();
    saveUnifiedConfig(prefs, { destination: { kind: "github", owner: "yo", repo: "notas" }, folderPath: null, continuous: false });
    const { user, controller } = await setup({ preferences: prefs });
    await user.type(await screen.findByLabelText("Token de GitHub"), "ghp_nuevo");
    await user.click(screen.getByRole("button", { name: "Guardar destino" }));
    await waitFor(() => expect(controller.destinationChanged).toHaveBeenCalled());
  });
});
