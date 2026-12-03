import { describe, it, expect } from "vitest";
import {
  createGitHubRepo,
  fetchGitHubUser,
  listGitHubRepos,
  pollGitHubDeviceToken,
  requestGitHubDeviceCode,
} from "./githubAuth";

const jsonRes = (status: number, body: unknown) => ({
  status,
  headers: { get: () => null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

describe("GitHub Device Flow", () => {
  it("solicita el código de dispositivo con client_id y scope repo", async () => {
    let sentBody = "";
    const f = async (_url: string, init?: { body?: string }) => {
      sentBody = String(init?.body ?? "");
      return jsonRes(200, {
        device_code: "dc_123",
        user_code: "ABCD-1234",
        verification_uri: "https://github.com/login/device",
        expires_in: 900,
        interval: 5,
      });
    };
    const r = await requestGitHubDeviceCode({ fetch: f as never, clientId: "gh_cid" });
    expect(r).toEqual({
      ok: true,
      value: {
        deviceCode: "dc_123",
        userCode: "ABCD-1234",
        verificationUri: "https://github.com/login/device",
        expiresIn: 900,
        interval: 5,
      },
    });
    const p = new URLSearchParams(sentBody);
    expect(p.get("client_id")).toBe("gh_cid");
    expect(p.get("scope")).toBe("repo");
  });

  it("sondea hasta recibir access_token manejando authorization_pending y slow_down", async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const f = async () => {
      calls++;
      if (calls === 1) return jsonRes(200, { error: "authorization_pending" });
      if (calls === 2) return jsonRes(200, { error: "slow_down" });
      return jsonRes(200, { access_token: "gho_ok" });
    };
    const r = await pollGitHubDeviceToken({
      fetch: f as never,
      clientId: "gh_cid",
      deviceCode: "dc_123",
      interval: 1,
      sleep: async (ms) => { sleeps.push(ms); },
    });
    expect(r).toEqual({ ok: true, accessToken: "gho_ok" });
    expect(sleeps).toEqual([1000, 6000]);
  });

  it("cancela el sondeo si se aborta la señal", async () => {
    const ac = new AbortController();
    ac.abort();
    const r = await pollGitHubDeviceToken({
      fetch: (async () => jsonRes(200, { error: "authorization_pending" })) as never,
      clientId: "gh_cid",
      deviceCode: "dc_123",
      signal: ac.signal,
    });
    expect(r.ok).toBe(false);
  });

  it("obtiene usuario, lista repositorios y crea repositorio privado", async () => {
    const f = async (url: string, init?: { method?: string; body?: string }) => {
      if (url.endsWith("/user")) return jsonRes(200, { login: "vic", name: "Víctor" });
      if (url.includes("/user/repos") && (!init?.method || init.method === "GET")) {
        return jsonRes(200, [{ owner: { login: "vic" }, name: "notas", full_name: "vic/notas", private: true }]);
      }
      if (url.endsWith("/user/repos") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        expect(body).toEqual({ name: "v-note-backup", private: true, auto_init: true });
        return jsonRes(201, { owner: { login: "vic" }, name: "v-note-backup", full_name: "vic/v-note-backup", private: true });
      }
      return jsonRes(404, {});
    };
    const user = await fetchGitHubUser(f as never, "tok");
    expect(user).toEqual({ ok: true, value: { login: "vic", name: "Víctor" } });
    const repos = await listGitHubRepos(f as never, "tok");
    expect(repos).toEqual({ ok: true, value: [{ owner: "vic", name: "notas", fullName: "vic/notas", isPrivate: true }] });
    const created = await createGitHubRepo(f as never, "tok", "v-note-backup", true);
    expect(created).toEqual({ ok: true, value: { owner: "vic", name: "v-note-backup", fullName: "vic/v-note-backup", isPrivate: true } });
  });
});
