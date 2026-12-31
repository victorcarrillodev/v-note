import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryKeychain, ok, oauthDefaults, oauthSecrets } from "@vnote/shared";
import type { LocalSyncState, RemoteManifest, SyncStateStore } from "@vnote/modules/backup";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { MemoryPreferences } from "@vnote/modules/settings/ui";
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
      pickFolder={async () => "/home/u/Respaldo"} oauth={{ redirectUri: "http://127.0.0.1:1/cb", authorize: async () => "" }} onRestoreAll={onRestoreAll} showDropbox {...over} />,
  );
  return { user, controller, prefs, keychain, onRestoreAll, ...r };
}

describe("UnifiedBackupPanel", () => {
  it("en la web avisa que los respaldos solo corren con la app abierta y que web y escritorio no comparten datos (RF-19)", async () => {
    await setup({ platform: "web" });
    expect(screen.getByText(/solo se ejecutan mientras la aplicación esté abierta/i)).toBeInTheDocument();
    expect(screen.getByText(/no comparten datos/i)).toBeInTheDocument();
  });
  it("en el escritorio no muestra ese aviso", async () => {
    await setup({ platform: "desktop" });
    expect(screen.queryByText(/no comparten datos/i)).toBeNull();
  });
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

  it("activar el cifrado guarda la contraseña en el llavero y no en la configuración (RF-17)", async () => {
    const { user, prefs, keychain, controller } = await setup({ legacyWorkspaces: async () => ["Redes"] });
    await user.click(screen.getByRole("switch", { name: "Cifrar el respaldo" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Redes/)).toBeInTheDocument();
    expect(within(dialog).getByText(/backup-manifest\.json/)).toBeInTheDocument();
    const enable = within(dialog).getByRole("button", { name: "Activar cifrado" });
    await user.type(within(dialog).getByLabelText("Contraseña"), "corta");
    expect(within(dialog).getByText("La contraseña debe tener al menos 15 caracteres.")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Contraseña"), "-clave-secreta");
    await user.type(within(dialog).getByLabelText("Repite la contraseña"), "otra");
    expect(within(dialog).getByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText("Repite la contraseña"));
    await user.type(within(dialog).getByLabelText("Repite la contraseña"), "corta-clave-secreta");
    expect(enable).toBeDisabled(); // falta reconocer que la contraseña es irrecuperable
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(enable);
    await waitFor(async () => expect(await keychain.get("backup.password")).toBe("corta-clave-secreta"));
    expect(loadUnifiedConfig(prefs).encrypted).toBe(true);
    expect(prefs.get("backup_unified")).not.toContain("corta-clave-secreta");
    expect(controller.destinationChanged).toHaveBeenCalled();
    await user.click(screen.getByRole("switch", { name: "Cifrar el respaldo" }));
    expect(loadUnifiedConfig(prefs).encrypted).toBeUndefined();
  });

  it("restaurar todo avisa a la aplicación", async () => {
    const { user, onRestoreAll } = await setup();
    await user.click(screen.getByRole("button", { name: "Restaurar todo" }));
    expect(onRestoreAll).toHaveBeenCalledTimes(1);
  });

  it("por defecto solo ofrece Carpeta local, Google Drive y GitHub (Dropbox oculto)", async () => {
    await setup({ showDropbox: false });
    expect(screen.getAllByRole("radio").map((r) => r.textContent?.trim())).toEqual(["Carpeta local", "Google Drive", "GitHub"]);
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
    await user.click(screen.getByRole("button", { name: "Conectar con Dropbox" }));
    expect(await screen.findByText(/llavero bloqueado/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conectar con Dropbox" })).toBeEnabled();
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
    const { user, prefs, controller } = await setup({
      fetch: f as never,
      oauth: {
        redirectUri: "http://127.0.0.1:1/cb",
        authorize: async (url: string) => `http://127.0.0.1:1/cb?code=c&state=${new URL(url).searchParams.get("state")}`,
      },
    });
    await user.click(screen.getByRole("radio", { name: "Google Drive" }));
    await user.click(screen.getByRole("button", { name: "Conectar con Google Drive" }));
    expect(await screen.findByText(/Conectado como ana@example.com/)).toBeInTheDocument();
    expect(loadUnifiedConfig(prefs).destination).toMatchObject({ kind: "google-drive", folderId: "f_backup", folderName: "v-note-backup", accountLabel: "ana@example.com" });
    expect(loadUnifiedConfig(prefs).continuous).toBe(true);
    expect(controller.setContinuous).toHaveBeenCalledWith(true);
    expect(controller.syncNow).toHaveBeenCalled();
  });

  it("Google Drive con respaldos existentes abre el modal de bienvenida de sync y NO dispara syncNow antes de elegir", async () => {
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
      return { status: 200, headers: { get: () => null }, json: async () => ({ files: [{ id: "f_backup", name: "v-note-backup" }] }), text: async () => "" };
    };
    const onResolveOnboarding = vi.fn().mockResolvedValue(undefined);
    const { user, controller } = await setup({
      fetch: f as never,
      oauth: {
        redirectUri: "http://127.0.0.1:1/cb",
        authorize: async (url: string) => `http://127.0.0.1:1/cb?code=c&state=${new URL(url).searchParams.get("state")}`,
      },
      onInspectDestination: async () => ({
        ok: true,
        value: {
          kind: "has_data" as const,
          info: { kind: "google-drive" as const, label: "Google Drive", fingerprint: "gdrive:f_backup", writable: true },
          manifest: { format: "vnote-backup", version: 4, updatedAt: 1000, files: {} } as never,
          summary: { workspaceCount: 2, pageCount: 15, updatedAt: 1000, deviceName: "PC anterior" },
        },
      }),
      onResolveOnboarding,
    });
    await user.click(screen.getByRole("radio", { name: "Google Drive" }));
    await user.click(screen.getByRole("button", { name: "Conectar con Google Drive" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(controller.syncNow).not.toHaveBeenCalled();
  });

  it("mientras espera la autorización avisa que se abrió el navegador, ofrece reabrir la página y cancelar", async () => {
    let finish: (v: string) => void = () => {};
    let authUrl = "";
    const openAuthUrl = vi.fn();
    const cancel = vi.fn(async () => finish(""));
    const { user } = await setup({
      openAuthUrl,
      oauth: { redirectUri: "http://127.0.0.1:1/cb", authorize: (url: string) => { authUrl = url; return new Promise<string>((r) => { finish = r; }); }, cancel },
    });
    await user.click(screen.getByRole("radio", { name: "Google Drive" }));
    await user.click(screen.getByRole("button", { name: "Conectar con Google Drive" }));

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Se abrió tu navegador");
    expect(status).toHaveTextContent("Autoriza");
    await user.click(screen.getByRole("button", { name: "Abrir la página de nuevo" }));
    expect(openAuthUrl).toHaveBeenCalledWith(authUrl);
    await user.click(screen.getByRole("button", { name: "Cancelar autorización" }));
    expect(cancel).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  });

  it("Google Drive no pide Client ID, ID de carpeta ni configuración avanzada: solo «Conectar»", async () => {
    const secrets = oauthSecrets as unknown as Record<string, string>;
    const prev = secrets["google-drive"];
    secrets["google-drive"] = "sec_app";
    try {
      const { user } = await setup();
      await user.click(screen.getByRole("radio", { name: "Google Drive" }));
      expect(screen.getByRole("button", { name: "Conectar con Google Drive" })).toBeInTheDocument();
      expect(screen.queryByLabelText("Client ID de OAuth")).not.toBeInTheDocument();
      expect(screen.queryByText("Configuración avanzada")).not.toBeInTheDocument();
    } finally {
      secrets["google-drive"] = prev ?? "";
    }
  });

  it("Google Drive avisa y muestra configuración avanzada cuando falta el secreto OAuth en la compilación", async () => {
    const secrets = oauthSecrets as unknown as Record<string, string>;
    const prev = secrets["google-drive"];
    secrets["google-drive"] = "";
    try {
      const { user } = await setup();
      await user.click(screen.getByRole("radio", { name: "Google Drive" }));
      expect(screen.getByText(/no incluye el secreto OAuth predeterminado/i)).toBeInTheDocument();
      expect(screen.getByLabelText("Client ID de OAuth")).toBeInTheDocument();
      expect(screen.getByLabelText(/Client Secret de OAuth/i)).toBeInTheDocument();
    } finally {
      secrets["google-drive"] = prev ?? "";
    }
  });

  it("Google Drive envía el Client Secret guardado en el llavero al conectar si falta el secreto integrado", async () => {
    const secrets = oauthSecrets as unknown as Record<string, string>;
    const prev = secrets["google-drive"];
    secrets["google-drive"] = "";
    const tokenBodies: string[] = [];
    const keychain = new MemoryKeychain();
    await keychain.set("oauth:client-secret:google-drive", "sec_custom_llavero");
    const f = async (url: string, init?: { body?: string }) => {
      if (url.includes("oauth2.googleapis.com/token")) {
        tokenBodies.push(String(init?.body ?? ""));
        return { status: 200, headers: { get: () => null }, json: async () => ({ access_token: "acc", refresh_token: "ref", expires_in: 3600 }), text: async () => "" };
      }
      return { status: 200, headers: { get: () => null }, json: async () => ({ files: [{ id: "folder-1", name: "v-note-backup" }] }), text: async () => "" };
    };
    try {
      const { user } = await setup({
        keychain,
        fetch: f as never,
        oauth: {
          redirectUri: "http://127.0.0.1:1/cb",
          authorize: async (authUrl) => {
            const st = new URL(authUrl).searchParams.get("state") ?? "";
            return `http://127.0.0.1:1/cb?code=c1&state=${st}`;
          },
        },
      });
      await user.click(screen.getByRole("radio", { name: "Google Drive" }));
      // Aun con el secreto guardado en el llavero, «Configuración avanzada» sigue accesible para actualizarlo.
      expect(screen.getByText("Configuración avanzada")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Conectar con Google Drive" }));
      await waitFor(() => expect(tokenBodies).toHaveLength(1));
      expect(tokenBodies[0]).toContain("client_secret=sec_custom_llavero");
    } finally {
      secrets["google-drive"] = prev ?? "";
    }
  });

  it("Google Drive usa y guarda en el llavero el Client Secret escrito aunque se pulse «Conectar» sin guardar antes", async () => {
    const secrets = oauthSecrets as unknown as Record<string, string>;
    const prev = secrets["google-drive"];
    secrets["google-drive"] = "";
    const tokenBodies: string[] = [];
    const keychain = new MemoryKeychain();
    const f = async (url: string, init?: { body?: string }) => {
      if (url.includes("oauth2.googleapis.com/token")) {
        tokenBodies.push(String(init?.body ?? ""));
        return { status: 200, headers: { get: () => null }, json: async () => ({ access_token: "acc", refresh_token: "ref", expires_in: 3600 }), text: async () => "" };
      }
      return { status: 200, headers: { get: () => null }, json: async () => ({ files: [{ id: "folder-1", name: "v-note-backup" }] }), text: async () => "" };
    };
    try {
      const { user } = await setup({
        keychain,
        fetch: f as never,
        oauth: {
          redirectUri: "http://127.0.0.1:1/cb",
          authorize: async (authUrl) => {
            const st = new URL(authUrl).searchParams.get("state") ?? "";
            return `http://127.0.0.1:1/cb?code=c1&state=${st}`;
          },
        },
      });
      await user.click(screen.getByRole("radio", { name: "Google Drive" }));
      await user.type(screen.getByLabelText(/Client Secret de OAuth/i), "sec_escrito_directo");
      await user.click(screen.getByRole("button", { name: "Conectar con Google Drive" }));
      await waitFor(() => expect(tokenBodies).toHaveLength(1));
      expect(tokenBodies[0]).toContain("client_secret=sec_escrito_directo");
      expect(await keychain.get("oauth:client-secret:google-drive")).toBe("sec_escrito_directo");
    } finally {
      secrets["google-drive"] = prev ?? "";
    }
  });

  describe("con Client ID de la app incluido (sin configuración técnica)", () => {
    const defaults = oauthDefaults as unknown as Record<string, string>;
    const saved = { ...defaults };
    beforeEach(() => { defaults["dropbox"] = "dbx_app"; defaults["github"] = "gh_app"; });
    afterEach(() => { Object.assign(defaults, saved); });

    it("Dropbox solo ofrece «Conectar»: sin Client ID ni configuración avanzada", async () => {
      const { user } = await setup();
      await user.click(screen.getByRole("radio", { name: "Dropbox" }));
      expect(screen.getByRole("button", { name: "Conectar con Dropbox" })).toBeInTheDocument();
      expect(screen.queryByLabelText("Client ID de OAuth")).not.toBeInTheDocument();
      expect(screen.queryByText("Configuración avanzada")).not.toBeInTheDocument();
    });

    it("GitHub no pide token, repositorio ni Client ID; crea el repositorio privado al conectar", async () => {
      const created: string[] = [];
      const f = async (url: string, init?: { method?: string; body?: string | Uint8Array }) => {
        const res = (body: unknown, status = 200) => ({ status, headers: { get: () => null }, json: async () => body, text: async () => "" });
        if (url.endsWith("/user")) return res({ login: "vic", name: "Víctor" });
        if (url.endsWith("/user/repos") && init?.method === "POST") { created.push(String(init.body)); return res({ owner: { login: "vic" }, name: "v-note-backup", full_name: "vic/v-note-backup", private: true }, 201); }
        if (url.includes("/user/repos")) return res([]);
        return res({});
      };
      const keychain = new MemoryKeychain();
      await keychain.set("github:backup", "ghp_tok");
      const { user, prefs } = await setup({ fetch: f as never, keychain });
      await user.click(screen.getByRole("radio", { name: "GitHub" }));
      await waitFor(() => expect(loadUnifiedConfig(prefs).destination).toMatchObject({ kind: "github", owner: "vic", repo: "v-note-backup" }));
      expect(created).toHaveLength(1);
      expect(screen.queryByLabelText("Token de GitHub")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Client ID de GitHub (OAuth)")).not.toBeInTheDocument();
      expect(await screen.findByText(/repositorio privado «vic\/v-note-backup»/)).toBeInTheDocument();
    });
  });

  it("el selector de destino muestra el logo de cada servicio", async () => {
    await setup();
    for (const name of ["Google Drive", "Dropbox", "GitHub"]) {
      expect(screen.getByRole("radio", { name }).querySelector("svg[data-brand]")).not.toBeNull();
    }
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

  it("si cambias de destino mientras una consulta de GitHub sigue en curso, el destino elegido no se revierte", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const f = async (url: string) => {
      await gate;
      const body = url.endsWith("/user") ? { login: "vic", name: "Víctor" } : [];
      return { status: 200, headers: { get: () => null }, json: async () => body, text: async () => "" };
    };
    const keychain = new MemoryKeychain();
    await keychain.set("github:backup", "ghp_tok");
    const { user, prefs } = await setup({ fetch: f as never, keychain });
    await user.click(screen.getByRole("radio", { name: "GitHub" }));
    await user.click(screen.getByRole("radio", { name: "Carpeta local" }));
    release();
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(loadUnifiedConfig(prefs).destination.kind).toBe("local-folder");
    expect(screen.getByRole("radio", { name: "Carpeta local" })).toHaveAttribute("aria-checked", "true");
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

  it("T-067: carga y guarda el nombre editable del equipo en SyncStateStore", async () => {
    let saved: LocalSyncState | null = {
      deviceId: "dev-1",
      deviceName: "Equipo Viejo",
      destinationFingerprint: null,
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [],
      lastSyncAt: null,
    };
    const syncState: SyncStateStore = {
      load: vi.fn(async () => saved),
      save: vi.fn(async (s) => { saved = s; }),
      clearDestinationState: vi.fn(async () => {}),
      loadBaseFiles: vi.fn(async () => new Map()),
      saveBaseFiles: vi.fn(async () => {}),
    };

    const { user } = await setup({ syncState });
    const input = await screen.findByLabelText("Nombre de este equipo");
    await waitFor(() => expect(input).toHaveValue("Equipo Viejo"));

    await user.clear(input);
    await user.type(input, "Laptop de Estudio");
    await user.click(screen.getByRole("button", { name: "Guardar nombre" }));

    await waitFor(() => expect(syncState.save).toHaveBeenCalled());
    expect(saved?.deviceName).toBe("Laptop de Estudio");
    expect(saved?.deviceId).toBe("dev-1");
  });

  it("T-068: al conectar/elegir destino ejecuta onInspectDestination y abre SyncOnboardingDialog si hay datos remotos", async () => {
    const manifest: RemoteManifest = { version: 4, updatedAt: Date.UTC(2026, 11, 9, 12, 0), files: {} };
    const onInspectDestination = vi.fn(async () => ok({
      kind: "has_data" as const,
      info: { kind: "local-folder" as const, label: "Respaldo", writable: true },
      manifest,
      summary: { workspaceCount: 3, pageCount: 22, updatedAt: Date.UTC(2026, 11, 9, 12, 0), deviceName: "PC Casa" },
    }));
    const onResolveOnboarding = vi.fn(async () => {});

    const { user } = await setup({
      hasLocalData: false,
      onInspectDestination,
      onResolveOnboarding,
    });

    await user.click(screen.getByRole("button", { name: "Elegir carpeta" }));
    await waitFor(() => expect(onInspectDestination).toHaveBeenCalledTimes(1));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/3 espacios y 22 páginas/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Traer datos de mi cuenta" }));
    await waitFor(() => expect(onResolveOnboarding).toHaveBeenCalledWith("pull_replace"));
  });

  it("T-069: muestra botón «Historial de versiones» cuando el destino soporta revisiones y restaura mediante RevisionHistoryDialog", async () => {
    const onListRevisions = vi.fn(async () => ok([
      { id: "rev-9", createdAt: Date.UTC(2026, 11, 9, 10, 0), label: "Commit nueve", deviceName: "Desktop" },
    ]));
    const onRestoreRevision = vi.fn(async () => {});

    const { user } = await setup({ onListRevisions, onRestoreRevision });

    const btn = screen.getByRole("button", { name: "Historial de versiones" });
    await user.click(btn);
    await waitFor(() => expect(onListRevisions).toHaveBeenCalledTimes(1));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Commit nueve")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Restaurar esta versión" }));
    await waitFor(() => expect(onRestoreRevision).toHaveBeenCalledWith({ revisionId: "rev-9", propagateToRemote: true }));
  });

  it("T-070: sección de respaldo manual permite exportar, importar paquete y revertir el último rollback con confirmación", async () => {
    const onExportSnapshot = vi.fn(async () => {});
    const onImportSnapshot = vi.fn(async () => {});
    const onRevertRollback = vi.fn(async () => {});

    const { user } = await setup({
      onExportSnapshot,
      onImportSnapshot,
      latestRollback: {
        id: "rb-1",
        createdAt: 5000,
        reason: "initial-pull-replace",
        workspaceCount: 2,
        pageCount: 10,
      },
      onRevertRollback,
    });

    await user.click(screen.getByRole("button", { name: "Exportar paquete manual" }));
    expect(onExportSnapshot).toHaveBeenCalledTimes(1);

    const fileInput = screen.getByLabelText("Importar paquete manual", { selector: "input[type='file']" }) as HTMLInputElement;
    const file = new File([new TextEncoder().encode('{"packageVersion":1}')], "snapshot.json", { type: "application/json" });
    await user.upload(fileInput, file);
    await waitFor(() => expect(onImportSnapshot).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Revertir última restauración" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Revertir última restauración" }));
    await waitFor(() => expect(onRevertRollback).toHaveBeenCalledTimes(1));
  });

  it("T-068b: si onInspectDestination devuelve unsupported_version, muestra el error y no abre el diálogo", async () => {
    const manifest: RemoteManifest = { version: 4, maxFormatVersion: 99, updatedAt: 1000, files: {} };
    const onInspectDestination = vi.fn(async () => ok({
      kind: "unsupported_version" as const,
      info: { kind: "local-folder" as const, label: "Respaldo", writable: true },
      manifest,
      message: "Versión de formato no compatible",
    }));
    const onResolveOnboarding = vi.fn(async () => {});

    const { user } = await setup({ onInspectDestination, onResolveOnboarding });
    await user.click(screen.getByRole("button", { name: "Elegir carpeta" }));

    expect(await screen.findByText("Versión de formato no compatible")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("T-070b: oculta el botón de rollback cuando latestRollback es null", async () => {
    await setup({
      onExportSnapshot: vi.fn(async () => {}),
      latestRollback: null,
      onRevertRollback: vi.fn(async () => {}),
    });

    expect(screen.getByRole("button", { name: "Exportar paquete manual" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revertir última restauración" })).not.toBeInTheDocument();
  });
});
