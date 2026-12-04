import { err, ok, type Result } from "@vnote/shared";
import type { DestResult } from "../domain/destination";
import { classifyHttpError, redactToken, type FetchLike } from "./destinations/githubClient";

export type DeviceCodeResponse = {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
};

export type GitHubUser = {
  login: string;
  name?: string;
};

export type GitHubRepoSummary = {
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
};

const API = "https://api.github.com";

const apiHeaders = (token: string) => ({
  authorization: `Bearer ${token}`,
  accept: "application/vnd.github+json",
  "x-github-api-version": "2022-11-28",
  "content-type": "application/json",
});

/** Inicia el Device Flow (RFC 8628) de GitHub sin necesidad de secreto de cliente ni servidor local. */
export async function requestGitHubDeviceCode(i: {
  fetch: FetchLike;
  clientId: string;
  scope?: string;
}): Promise<Result<DeviceCodeResponse, string>> {
  let res;
  try {
    res = await i.fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: i.clientId, scope: i.scope ?? "repo" }).toString(),
    });
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
  let json: Record<string, unknown> = {};
  try { json = (await res.json()) as Record<string, unknown>; } catch { /* cuerpo vacío */ }
  if (res.status < 200 || res.status >= 300 || typeof json.device_code !== "string" || typeof json.user_code !== "string") {
    return err(String(json.error_description ?? json.error ?? `HTTP ${res.status}`));
  }
  return ok({
    deviceCode: json.device_code,
    userCode: json.user_code,
    verificationUri: typeof json.verification_uri === "string" ? json.verification_uri : "https://github.com/login/device",
    expiresIn: Number(json.expires_in ?? 900),
    interval: Math.max(1, Number(json.interval ?? 5)),
  });
}

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) { resolve(); return; }
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });

/** Sondea el endpoint de token de GitHub hasta que la persona autorice, rechace o cancele. */
export async function pollGitHubDeviceToken(i: {
  fetch: FetchLike;
  clientId: string;
  deviceCode: string;
  interval?: number;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
}): Promise<{ ok: true; accessToken: string } | { ok: false; message: string }> {
  let waitSec = Math.max(1, i.interval ?? 5);
  const wait = i.sleep ?? ((ms: number) => defaultSleep(ms, i.signal));

  while (!i.signal?.aborted) {
    let res;
    try {
      res = await i.fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: i.clientId,
          device_code: i.deviceCode,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        }).toString(),
      });
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : String(e) };
    }
    let json: Record<string, unknown> = {};
    try { json = (await res.json()) as Record<string, unknown>; } catch { /* cuerpo vacío */ }
    if (typeof json.access_token === "string") return { ok: true, accessToken: json.access_token };

    const code = typeof json.error === "string" ? json.error : "";
    if (code === "authorization_pending") {
      await wait(waitSec * 1000);
      continue;
    }
    if (code === "slow_down") {
      waitSec += 5;
      await wait(waitSec * 1000);
      continue;
    }
    if (code === "access_denied") return { ok: false, message: "Autorización rechazada en GitHub" };
    if (code === "expired_token") return { ok: false, message: "El código de autorización caducó; inténtalo de nuevo" };
    return { ok: false, message: String(json.error_description ?? (code || `HTTP ${res.status}`)) };
  }
  return { ok: false, message: "Conexión cancelada" };
}

/** Obtiene el usuario autenticado de GitHub (para mostrar identidad y autocompletar propietario). */
export async function fetchGitHubUser(fetch: FetchLike, token: string): Promise<DestResult<GitHubUser>> {
  try {
    const res = await fetch(`${API}/user`, { method: "GET", headers: apiHeaders(token) });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.status < 200 || res.status >= 300 || typeof json.login !== "string") {
      const msg = redactToken(String(json.message ?? `HTTP ${res.status}`), token);
      return err({ ...classifyHttpError(res.status, res.headers, msg), message: msg, status: res.status });
    }
    return ok({
      login: json.login,
      ...(typeof json.name === "string" && json.name ? { name: json.name } : {}),
    });
  } catch (e) {
    return err({ kind: "OFFLINE", message: redactToken(e instanceof Error ? e.message : String(e), token), retryable: true });
  }
}

/** Lista los repositorios propios más recientes para que el usuario elija sin escribir nombres a mano. */
export async function listGitHubRepos(fetch: FetchLike, token: string): Promise<DestResult<GitHubRepoSummary[]>> {
  try {
    const res = await fetch(`${API}/user/repos?sort=updated&per_page=50&affiliation=owner`, { method: "GET", headers: apiHeaders(token) });
    const json = await res.json().catch(() => null);
    if (res.status < 200 || res.status >= 300 || !Array.isArray(json)) {
      const raw = json && typeof json === "object" && "message" in json ? String((json as { message: unknown }).message) : `HTTP ${res.status}`;
      const msg = redactToken(raw, token);
      return err({ ...classifyHttpError(res.status, res.headers, msg), message: msg, status: res.status });
    }
    return ok(
      json
        .filter((r): r is { owner?: { login?: string }; name: string; full_name?: string; private?: boolean } => !!r && typeof r.name === "string")
        .map((r) => ({
          owner: r.owner?.login ?? "",
          name: r.name,
          fullName: r.full_name ?? r.name,
          isPrivate: Boolean(r.private),
        })),
    );
  } catch (e) {
    return err({ kind: "OFFLINE", message: redactToken(e instanceof Error ? e.message : String(e), token), retryable: true });
  }
}

/** Crea un repositorio (privado por defecto) listo para recibir respaldos. */
export async function createGitHubRepo(fetch: FetchLike, token: string, name: string, isPrivate = true): Promise<DestResult<GitHubRepoSummary>> {
  try {
    const res = await fetch(`${API}/user/repos`, {
      method: "POST",
      headers: apiHeaders(token),
      body: JSON.stringify({ name, private: isPrivate, auto_init: true }),
    });
    const json = (await res.json().catch(() => ({}))) as { owner?: { login?: string }; name?: string; full_name?: string; private?: boolean; message?: string };
    if (res.status < 200 || res.status >= 300 || typeof json.name !== "string") {
      const msg = redactToken(String(json.message ?? `HTTP ${res.status}`), token);
      return err({ ...classifyHttpError(res.status, res.headers, msg), message: msg, status: res.status });
    }
    return ok({
      owner: json.owner?.login ?? "",
      name: json.name,
      fullName: json.full_name ?? json.name,
      isPrivate: Boolean(json.private),
    });
  } catch (e) {
    return err({ kind: "OFFLINE", message: redactToken(e instanceof Error ? e.message : String(e), token), retryable: true });
  }
}
