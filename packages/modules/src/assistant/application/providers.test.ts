// T-075 y T-076 (spec 015, RF-25, RF-17, RF-26): protocolo de Ollama y de la API con un `fetch` falso; la clave sale del llavero.
import { describe, expect, it } from "vitest";
import { MemoryKeychain, ok } from "@vnote/shared";
import type { AiFetch } from "../ports/AiProvider";
import { API_URLS, OLLAMA_URL, aiKeyAccount, type CloudProviderKind } from "../domain/settings";
import { cloudProvider, ollamaProvider, providerFor } from "./providers";

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
function fakeFetch(status: number, json: unknown): AiFetch & { calls: Call[] } {
  const calls: Call[] = [];
  const f = (async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  }) as AiFetch & { calls: Call[] };
  f.calls = calls;
  return f;
}

describe("ollamaProvider", () => {
  it("llama a 127.0.0.1:11434 sin streaming y devuelve `response`", async () => {
    const f = fakeFetch(200, { response: "hola" });
    expect(await ollamaProvider(f, "llama3.2").complete("di hola")).toEqual(ok("hola"));
    expect(f.calls[0]).toMatchObject({ url: OLLAMA_URL, body: { model: "llama3.2", prompt: "di hola", stream: false } });
    expect(OLLAMA_URL).toBe("http://127.0.0.1:11434/api/generate");
  });

  it("si Ollama no está corriendo, falla con motivo «unreachable»", async () => {
    const f: AiFetch = async () => { throw new TypeError("Failed to fetch"); };
    const r = await ollamaProvider(f, "m").complete("x");
    expect(!r.ok && r.error.details?.reason).toBe("unreachable");
  });
});

const withKey = async (kind: CloudProviderKind, key = "sk-secreta") => { const k = new MemoryKeychain(); await k.set(aiKeyAccount(kind), key); return k; };

describe("cloudProvider", () => {
  it("sin clave en el llavero no hace ninguna petición", async () => {
    const f = fakeFetch(200, {});
    const r = await cloudProvider("openai", f, new MemoryKeychain(), "m").complete("x");
    expect(!r.ok && r.error.details?.reason).toBe("noKey");
    expect(f.calls).toHaveLength(0);
  });

  const cases: [CloudProviderKind, unknown, string, string][] = [
    ["openai", { choices: [{ message: { content: "resumen" } }] }, API_URLS.openai, "Authorization"],
    ["mistral", { choices: [{ message: { content: "resumen" } }] }, API_URLS.mistral, "Authorization"],
    ["anthropic", { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: "resu" }, { type: "text", text: "men" }] }, API_URLS.anthropic, "x-api-key"],
    ["gemini", { candidates: [{ content: { parts: [{ text: "resumen" }] } }] }, `${API_URLS.gemini}/gemini-x:generateContent`, "x-goog-api-key"],
  ];
  it.each(cases)("%s: la clave va solo en una cabecera y se lee el texto de la respuesta", async (kind, reply, url, header) => {
    const f = fakeFetch(200, reply);
    expect(await cloudProvider(kind, f, await withKey(kind), kind === "gemini" ? "gemini-x" : "m").complete("resume")).toEqual(ok("resumen"));
    expect(f.calls[0]!.url).toBe(url);
    expect(f.calls[0]!.headers[header]).toContain("sk-secreta");
    expect(JSON.stringify(f.calls[0]!.body) + f.calls[0]!.url).not.toContain("sk-secreta");
  });

  it("cada proveedor usa su propia clave", async () => {
    const r = await cloudProvider("anthropic", fakeFetch(200, {}), await withKey("openai"), "m").complete("x");
    expect(!r.ok && r.error.details?.reason).toBe("noKey");
  });

  it("una negativa de Anthropic o una respuesta sin texto da «badReply»", async () => {
    const r = await cloudProvider("anthropic", fakeFetch(200, { stop_reason: "refusal", content: [] }), await withKey("anthropic"), "m").complete("x");
    expect(!r.ok && r.error.details?.reason).toBe("badReply");
  });

  it("una clave rechazada da «unauthorized»", async () => {
    const r = await cloudProvider("gemini", fakeFetch(403, {}), await withKey("gemini", "mala"), "m").complete("x");
    expect(!r.ok && r.error.details?.reason).toBe("unauthorized");
  });
});

describe("providerFor", () => {
  it("sin proveedor elegido no hay proveedor (RF-26)", () => {
    const f = fakeFetch(200, {});
    expect(providerFor({ provider: "none", model: "" }, f, new MemoryKeychain())).toBeNull();
    for (const p of ["ollama", "openai", "anthropic", "gemini", "mistral"] as const) expect(providerFor({ provider: p, model: "m" }, f, new MemoryKeychain())).not.toBeNull();
  });
});
