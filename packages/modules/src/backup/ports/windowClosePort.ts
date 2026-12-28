/** Puerto de ciclo de vida de cierre de ventana/pestaña para sincronizar cambios pendientes antes de salir (spec 018, RF-104). */
export interface WindowClosePort {
  /** Registra un manejador que corre al cerrarse la ventana/pestaña, acotado por `timeoutMs`. Devuelve función para desuscribirse. */
  onBeforeClose(handler: () => Promise<void> | void, options?: { timeoutMs?: number }): () => void;
}

/** Tiempo máximo por defecto para completar el guardado/sincronización al cerrar sin bloquear la salida. */
export const DEFAULT_WINDOW_CLOSE_TIMEOUT_MS = 4_000;
