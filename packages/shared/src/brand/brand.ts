import config from "../../../../brand.config.json";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

/** Único punto de acceso al nombre del producto (constitución, art. 7). */
export const brand = {
  name: config.name,
  appId: config.appId,
  /** «propietario/repositorio» de GitHub Releases donde se publican las versiones de escritorio; vacío = sin aviso de actualizaciones (P-2). */
  updateRepo: config.updateRepo,
} as const;

/** Client IDs OAuth públicos (sin secretos); los de Google, Dropbox y GitHub vienen en brand.config.json y las variables VITE_*_CLIENT_ID los sustituyen. */
export const oauthDefaults = {
  "google-drive": env.VITE_GOOGLE_CLIENT_ID || config.googleClientId,
  dropbox: env.VITE_DROPBOX_CLIENT_ID || config.dropboxClientId,
  github: env.VITE_GITHUB_CLIENT_ID || config.githubClientId,
} as const;

/**
 * Secretos de cliente OAuth de la aplicación, inyectados al compilar (nunca en el repo). Google exige el secreto en el
 * intercambio de tokens aunque el cliente sea de escritorio con PKCE; no es confidencial en ese tipo de cliente.
 */
export const oauthSecrets = {
  "google-drive": env.VITE_GOOGLE_CLIENT_SECRET ?? "",
  dropbox: "",
  github: "",
} as const;
