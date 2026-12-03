import config from "../../../brand.config.json";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

/** Único punto de acceso al nombre del producto (constitución, art. 7). */
export const brand = {
  name: config.name,
  appId: config.appId,
  /** «propietario/repositorio» de GitHub Releases donde se publican las versiones de escritorio; vacío = sin aviso de actualizaciones (P-2). */
  updateRepo: config.updateRepo,
} as const;

/** Client IDs OAuth opcionales configurados en tiempo de compilación (sin secretos). */
export const oauthDefaults = {
  "google-drive": env.VITE_GOOGLE_CLIENT_ID ?? "",
  dropbox: env.VITE_DROPBOX_CLIENT_ID ?? "",
  github: env.VITE_GITHUB_CLIENT_ID ?? "",
} as const;
