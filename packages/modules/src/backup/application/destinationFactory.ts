import { err, ok } from "@vnote/shared";
import { oauthDefaults, oauthSecrets } from "@vnote/shared";
import type { BackupDestination, DestResult } from "../domain/destination";
import { DropboxDestination } from "./destinations/dropboxDestination";
import { GitHubDestination } from "./destinations/githubDestination";
import { GoogleDriveDestination } from "./destinations/googleDriveDestination";
import type { FetchLike } from "./destinations/githubClient";
import { LocalFolderDestination, type FolderSyncPort } from "./destinations/localFolderDestination";
import { PackedDestination } from "./destinations/packedDestination";
import { EncryptedDestination } from "./destinations/encryptedDestination";
import { OAuthTokenStore, type OAuthProviderId } from "./oauthPkce";
import type { Keychain } from "@vnote/shared";

/** Configuración serializable del destino elegido (sin secretos: los tokens van al llavero). */
export type DestinationConfig =
  | { kind: "local-folder" }
  | { kind: "google-drive"; clientId?: string; folderId: string; folderName?: string; accountLabel?: string }
  | { kind: "dropbox"; clientId?: string; basePath?: string; accountLabel?: string }
  | { kind: "github"; owner: string; repo: string; branch?: string; accountLabel?: string };

export const GITHUB_BACKUP_ACCOUNT = "github:backup";
export const OAUTH_CLIENT_SECRET_PREFIX = "oauth:client-secret:";
export const oauthClientSecretAccount = (provider: OAuthProviderId): string => `${OAUTH_CLIENT_SECRET_PREFIX}${provider}`;
/** Cuenta del llavero con la contraseña del respaldo cifrado (RF-17): nunca va a la configuración, los registros ni el respaldo. */
export const BACKUP_PASSWORD_ACCOUNT = "backup.password";

/** Resuelve el Client ID efectivo: el personalizado si existe, o el predeterminado de la aplicación. */
export function resolveOAuthClientId(provider: OAuthProviderId | "github", customClientId?: string): string {
  return customClientId?.trim() || oauthDefaults[provider] || "";
}

/**
 * Secreto de cliente de la app: solo aplica con el Client ID de la app, nunca con uno propio de la persona.
 * Es la regla pura y con tablas inyectables (por eso se exporta: las pruebas la ejercitan sin tocar el entorno de compilación).
 */
export function resolveOAuthClientSecret(
  provider: OAuthProviderId | "github",
  clientId: string,
  secrets: Record<OAuthProviderId | "github", string> = oauthSecrets,
  defaults: Record<OAuthProviderId | "github", string> = oauthDefaults,
): string {
  return clientId && clientId === defaults[provider] ? secrets[provider] || "" : "";
}

/** Fragmento `{ clientSecret }` para los constructores OAuth, vacío si no hay secreto. Es la forma que usan los llamadores (con las tablas reales); se exporta porque la UI también conecta por OAuth. */
export function oauthSecretOf(provider: OAuthProviderId, clientId: string): { clientSecret?: string } {
  const secret = resolveOAuthClientSecret(provider, clientId);
  return secret ? { clientSecret: secret } : {};
}

export type DestinationDeps = {
  fetch: FetchLike;
  keychain: Keychain;
  /** Carpeta elegida por la persona (la aporta la plataforma). */
  folderPort: () => FolderSyncPort | null;
};

const bad = (message: string): DestResult<BackupDestination> => err({ kind: "INVALID", message, retryable: false });
const NAME = /^[A-Za-z0-9_.-]+$/;

export async function createDestination(cfg: DestinationConfig, d: DestinationDeps, opts: { encrypted?: boolean } = {}): Promise<DestResult<BackupDestination>> {
  const raw = await createRawDestination(cfg, d);
  if (!raw.ok) return raw;
  let password: string | null;
  try {
    password = await d.keychain.get(BACKUP_PASSWORD_ACCOUNT);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return err({ kind: "AUTH", message: `No se pudo leer el llavero: ${detail}`, retryable: true });
  }
  // Con el cifrado activo y sin contraseña se falla: nunca se sube en claro por descuido.
  if (opts.encrypted && !password) return err({ kind: "AUTH", message: "Falta la contraseña del respaldo cifrado", retryable: false });
  // Siempre se envuelve: con contraseña se descifra al leer aunque el cifrado esté apagado (al desactivarlo, lo cifrado se reescribe en claro);
  // sin ella, un respaldo cifrado falla con AUTH antes de tocar datos locales en vez de llegar como bytes ilegibles (RF-18).
  return ok(new PackedDestination(new EncryptedDestination(raw.value, password, opts.encrypted === true)));
}

async function createRawDestination(cfg: DestinationConfig, d: DestinationDeps): Promise<DestResult<BackupDestination>> {
  switch (cfg.kind) {
    case "local-folder": {
      const port = d.folderPort();
      return port ? ok(new LocalFolderDestination(port)) : bad("Elige primero una carpeta de destino");
    }
    case "google-drive": {
      const clientId = resolveOAuthClientId("google-drive", cfg.clientId);
      if (!clientId || !cfg.folderId.trim()) return bad("Faltan el client ID o la carpeta de Google Drive");
      const builtInSecret = oauthSecretOf("google-drive", clientId).clientSecret;
      const customSecret = builtInSecret ? "" : ((await d.keychain.get(oauthClientSecretAccount("google-drive")).catch(() => null))?.trim() ?? "");
      const clientSecret = builtInSecret || customSecret;
      const tokens = new OAuthTokenStore({ keychain: d.keychain, fetch: d.fetch, provider: "google-drive", clientId, ...(clientSecret ? { clientSecret } : {}) });
      return ok(new GoogleDriveDestination({ fetch: d.fetch, getAccessToken: (forceRefresh) => tokens.getAccessToken(forceRefresh), folderId: cfg.folderId.trim() }));
    }
    case "dropbox": {
      const clientId = resolveOAuthClientId("dropbox", cfg.clientId);
      if (!clientId) return bad("Falta el client ID de Dropbox");
      const builtInSecret = oauthSecretOf("dropbox", clientId).clientSecret;
      const customSecret = builtInSecret ? "" : ((await d.keychain.get(oauthClientSecretAccount("dropbox")).catch(() => null))?.trim() ?? "");
      const clientSecret = builtInSecret || customSecret;
      const tokens = new OAuthTokenStore({ keychain: d.keychain, fetch: d.fetch, provider: "dropbox", clientId, ...(clientSecret ? { clientSecret } : {}) });
      return ok(new DropboxDestination({ fetch: d.fetch, getAccessToken: (forceRefresh) => tokens.getAccessToken(forceRefresh), ...(cfg.basePath ? { basePath: cfg.basePath } : {}) }));
    }
    case "github": {
      if (!NAME.test(cfg.owner.trim()) || !NAME.test(cfg.repo.trim())) return bad("El propietario o el repositorio de GitHub no son válidos");
      const token = await d.keychain.get(GITHUB_BACKUP_ACCOUNT);
      if (!token) return err({ kind: "AUTH", message: "Falta el token de GitHub", retryable: false });
      return ok(new GitHubDestination({ fetch: d.fetch, token, owner: cfg.owner.trim(), repo: cfg.repo.trim(), ...(cfg.branch ? { branch: cfg.branch } : {}) }));
    }
  }
}
