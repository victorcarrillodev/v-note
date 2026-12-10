/** Lo mínimo de `fetch` que usa el cliente (se inyecta: el navegador, Tauri o el servidor falso de las pruebas). */
export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array }) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  text(): Promise<string>;
  /** Disponible en fetch real; los dobles de prueba pueden omitirlo (se usa `text()` como respaldo). */
  arrayBuffer?(): Promise<ArrayBuffer>;
}>;

export type BackupErrorKind =
  | "OFFLINE" | "AUTH" | "RATE_LIMIT" | "REPO_FULL" | "NO_PERMISSION" | "REPO_NOT_FOUND"
  | "REF_CONFLICT" | "INVALID" | "SERVER" | "UNKNOWN" | "TOO_LARGE" | "TREE_TRUNCATED"
  | "UNSUPPORTED_VERSION" | "QUOTA_EXCEEDED";

export type BackupError = { kind: BackupErrorKind; message: string; status?: number; retryable: boolean; retryAt?: number };
