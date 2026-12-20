// Proveedores del asistente (spec 015, RF-25): el protocolo de Ollama y de OpenAI, Anthropic, Gemini y Mistral; el transporte (`fetch`) lo inyecta cada plataforma,
// igual que los destinos del respaldo. Solo se crean si la persona eligió un proveedor (RF-26).
import { appError, err, ok, type Result } from "@vnote/shared";
import type { Keychain } from "@vnote/shared";
import type { AiFetch, AiProvider } from "../ports/AiProvider";
import { API_URLS, OLLAMA_URL, aiKeyAccount, isCloudProvider, type AssistantSettings, type CloudProviderKind } from "../domain/settings";

/** Motivo del fallo en `error.details.reason`, para que la interfaz lo explique. */
export type AiFailure = "empty" | "noKey" | "unauthorized" | "unreachable" | "http" | "badReply";
const fail = (reason: AiFailure, message: string) => err(appError(reason === "noKey" ? "NOT_FOUND" : "INVALID", message, { reason }));

async function post(fetch: AiFetch, url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<Result<unknown>> {
  let res: Awaited<ReturnType<AiFetch>>;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  } catch (e) {
    if (signal?.aborted) return err(appError("CANCELLED", "Cancelado"));
    return fail("unreachable", e instanceof Error ? e.message : String(e));
  }
  if (res.status === 401 || res.status === 403) return fail("unauthorized", `HTTP ${res.status}`);
  if (!res.ok) return fail("http", `HTTP ${res.status}`);
  try { return ok(await res.json()); } catch { return fail("badReply", "Respuesta no válida"); }
}

const text = (v: unknown): Result<string> => (typeof v === "string" && v !== "" ? ok(v) : fail("badReply", "Respuesta sin texto"));

/** Ollama en el equipo (`localhost:11434`): nada sale de la máquina. */
export function ollamaProvider(fetch: AiFetch, model: string, url = OLLAMA_URL): AiProvider {
  return {
    async complete(prompt, signal) {
      const r = await post(fetch, url, {}, { model, prompt, stream: false }, signal);
      return r.ok ? text((r.value as { response?: unknown }).response) : r;
    },
  };
}

type Wire = {
  url(model: string): string;
  headers(key: string): Record<string, string>;
  body(model: string, prompt: string): unknown;
  reply(json: unknown): unknown;
};
type J = Record<string, any>; // shortcut: respuestas leídas sin esquema; `text()` rechaza todo lo que no sea texto.
const openAiLike = (url: string): Wire => ({
  url: () => url,
  headers: (key) => ({ Authorization: `Bearer ${key}` }),
  body: (model, prompt) => ({ model, messages: [{ role: "user", content: prompt }] }),
  reply: (v) => (v as J).choices?.[0]?.message?.content,
});
const joinText = (parts: unknown): string | undefined => {
  if (!Array.isArray(parts)) return undefined;
  const texts = parts.filter((p: J) => typeof p?.text === "string" && (p.type === undefined || p.type === "text")).map((p: J) => p.text as string);
  return texts.length ? texts.join("") : undefined;
};

/** Protocolo de cada proveedor en la nube; la clave solo viaja en una cabecera, nunca en la URL ni en el cuerpo. */
const WIRES: Record<CloudProviderKind, Wire> = {
  openai: openAiLike(API_URLS.openai),
  mistral: openAiLike(API_URLS.mistral),
  anthropic: {
    url: () => API_URLS.anthropic,
    // La última cabecera habilita CORS en la web; en escritorio la petición sale desde Rust.
    headers: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-beta": "server-side-fallback-2026-07-01", "anthropic-dangerous-direct-browser-access": "true" }),
    body: (model, prompt) => ({ model, max_tokens: 16000, fallbacks: "default", messages: [{ role: "user", content: prompt }] }),
    reply: (v) => ((v as J).stop_reason === "refusal" ? undefined : joinText((v as J).content)),
  },
  gemini: {
    url: (model) => `${API_URLS.gemini}/${encodeURIComponent(model)}:generateContent`,
    headers: (key) => ({ "x-goog-api-key": key }),
    body: (_model, prompt) => ({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
    reply: (v) => joinText((v as J).candidates?.[0]?.content?.parts),
  },
};

/** Proveedor en la nube; la clave se lee del llavero en cada uso. */
export function cloudProvider(kind: CloudProviderKind, fetch: AiFetch, keychain: Keychain, model: string): AiProvider {
  const w = WIRES[kind];
  return {
    async complete(prompt, signal) {
      const key = await keychain.get(aiKeyAccount(kind)).catch(() => null);
      if (!key) return fail("noKey", "Falta la clave de la API");
      const r = await post(fetch, w.url(model), w.headers(key), w.body(model, prompt), signal);
      return r.ok ? text(w.reply(r.value)) : r;
    },
  };
}

/** El proveedor elegido en Ajustes, o `null` si no hay ninguno (entonces no se muestran acciones ni sale nada). */
export function providerFor(s: AssistantSettings, fetch: AiFetch, keychain: Keychain): AiProvider | null {
  if (s.provider === "ollama") return ollamaProvider(fetch, s.model);
  if (isCloudProvider(s.provider)) return cloudProvider(s.provider, fetch, keychain, s.model);
  return null;
}
