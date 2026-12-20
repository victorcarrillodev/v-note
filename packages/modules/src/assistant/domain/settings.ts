// Ajuste «Asistente» (spec 015, RF-25): qué proveedor usar y con qué modelo. Las claves de API NO van aquí: viven en el llavero.

export const AI_PROVIDERS = ["none", "ollama", "openai", "anthropic", "gemini", "mistral"] as const;
export type AiProviderKind = (typeof AI_PROVIDERS)[number];
/** Proveedores en la nube: necesitan clave y reciben el texto al usar una acción. */
export type CloudProviderKind = Exclude<AiProviderKind, "none" | "ollama">;
export const isCloudProvider = (p: AiProviderKind): p is CloudProviderKind => p !== "none" && p !== "ollama";
export type AssistantSettings = { provider: AiProviderKind; model: string };

/** Modelo por defecto de cada proveedor (la persona lo puede cambiar). */
export const DEFAULT_MODELS: Record<Exclude<AiProviderKind, "none">, string> = {
  ollama: "llama3.2",
  openai: "gpt-4o-mini",
  anthropic: "claude-opus-5-5",
  gemini: "gemini-2.5-flash",
  mistral: "mistral-small-latest",
};
/** Ollama local (127.0.0.1: Ollama no escucha en ::1 por defecto). */
export const OLLAMA_URL = "http://127.0.0.1:11434/api/generate";
/** Únicos destinos en la nube; el escritorio los vuelve a comprobar en Rust (`ai_post`). */
export const API_URLS: Record<CloudProviderKind, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  gemini: "https://generativelanguage.googleapis.com/v1beta/models",
  mistral: "https://api.mistral.ai/v1/chat/completions",
};
/** Cuenta del llavero con la clave de cada proveedor. */
export const aiKeyAccount = (p: CloudProviderKind) => `assistant-api-key.${p}`;

type Prefs = { get(key: string): string | null; set(key: string, value: string): unknown };
const P = "assistant.provider", M = "assistant.model";

/** Por defecto no hay proveedor: nada sale del equipo hasta que la persona elija uno (RF-26). */
export function loadAssistantSettings(prefs: Prefs): AssistantSettings {
  const raw = prefs.get(P);
  const provider = (AI_PROVIDERS as readonly string[]).includes(raw ?? "") ? (raw as AiProviderKind) : "none";
  const model = prefs.get(M)?.trim() || (provider === "none" ? "" : DEFAULT_MODELS[provider]);
  return { provider, model };
}

export function saveAssistantSettings(prefs: Prefs, s: AssistantSettings): void {
  prefs.set(P, s.provider);
  prefs.set(M, s.model.trim());
}
