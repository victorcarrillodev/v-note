import { describe, expect, it } from "vitest";
import type { Invoke } from "../databases/tauriSqlStore";
import { tauriAiFetch } from "./tauriAiFetch";

describe("tauriAiFetch", () => {
  it("manda la petición por `ai_post` y expone estado y JSON", async () => {
    const calls: unknown[] = [];
    const invoke = (async (cmd: string, args: unknown) => { calls.push([cmd, args]); return { status: 200, body: '{"response":"hola"}' }; }) as Invoke;
    const r = await tauriAiFetch(invoke)("http://127.0.0.1:11434/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    expect(r.ok).toBe(true);
    expect(await r.json()).toEqual({ response: "hola" });
    expect(calls).toEqual([["ai_post", { url: "http://127.0.0.1:11434/api/generate", headers: [["Content-Type", "application/json"]], body: "{}" }]]);
  });

  it("un estado de error no lanza y una cancelación sí", async () => {
    const invoke = (async () => ({ status: 401, body: "{}" })) as Invoke;
    expect((await tauriAiFetch(invoke)("u", { method: "POST", headers: {}, body: "" })).status).toBe(401);
    const ac = new AbortController();
    ac.abort();
    const never = (() => new Promise(() => {})) as Invoke;
    await expect(tauriAiFetch(never)("u", { method: "POST", headers: {}, body: "", signal: ac.signal })).rejects.toThrow("Cancelado");
  });
});
