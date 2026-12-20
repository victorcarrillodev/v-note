import type { Result } from "@vnote/shared";

/** Un modelo de lenguaje que completa un texto (spec 015, RF-25). Sin proveedor configurado no existe ninguno (RF-26). */
export interface AiProvider {
  complete(prompt: string, signal?: AbortSignal): Promise<Result<string>>;
}

/** Transporte HTTP que aporta cada plataforma (el `fetch` del webview o del navegador). */
export type AiFetch = (
  url: string,
  init: { method: "POST"; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
