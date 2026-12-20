import type { AiFetch } from "@vnote/modules/assistant";
import type { Invoke } from "../databases/tauriSqlStore";

/**
 * Transporte del asistente en escritorio: el comando `ai_post` de Rust hace la petición (lista blanca de destinos en Rust).
 * Evita que Ollama rechace el origen del webview en Windows y que la nube dependa de CORS.
 */
export function tauriAiFetch(invoke: Invoke): AiFetch {
  return async (url, init) => {
    // shortcut: cancelar solo deja de esperar; la petición en Rust sigue hasta terminar (o 300 s). Añadir cancelación en Rust si pesa.
    const call = invoke("ai_post", { url, headers: Object.entries(init.headers), body: init.body }) as Promise<{ status: number; body: string }>;
    const aborted = new Promise<never>((_, reject) => {
      if (init.signal?.aborted) reject(new DOMException("Cancelado", "AbortError"));
      init.signal?.addEventListener("abort", () => reject(new DOMException("Cancelado", "AbortError")), { once: true });
    });
    const r = await Promise.race([call, aborted]);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.body) as unknown };
  };
}
