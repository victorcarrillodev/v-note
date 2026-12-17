import type { FetchLike } from "./githubClient";

export type AuthFetchInit = { method?: string; headers?: Record<string, string>; body?: string | Uint8Array; signal?: AbortSignal };

/**
 * Petición con token OAuth para Google Drive y Dropbox (spec 013, T-014). Si responde 401, renueva el token y reintenta una vez.
 * Devuelve `null` si no hay token.
 */
export async function authFetch(
  d: { fetch: FetchLike; getAccessToken: (forceRefresh?: boolean) => Promise<string | null> },
  url: string,
  init: AuthFetchInit = {},
): Promise<Awaited<ReturnType<FetchLike>> | null> {
  const token = await d.getAccessToken();
  if (!token) return null;
  const res = await d.fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (res.status !== 401) return res;
  const fresh = await d.getAccessToken(true);
  if (!fresh) return res;
  return d.fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${fresh}` } });
}
