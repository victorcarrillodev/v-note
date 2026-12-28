import { DEFAULT_WINDOW_CLOSE_TIMEOUT_MS, type WindowClosePort } from "@vnote/modules/backup";

/** Evento de cierre de ventana compatible con `CloseRequestedEvent` de `@tauri-apps/api/window`. */
export interface TauriCloseEvent {
  preventDefault(): void;
}

/** Subconjunto mínimo de `Window` de `@tauri-apps/api/window` (`getCurrentWindow()`). */
export interface TauriCloseWindow {
  onCloseRequested(handler: (event: TauriCloseEvent) => void | Promise<void>): Promise<() => void>;
  close(): Promise<void>;
}

function runBounded(handler: () => Promise<void> | void, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = Promise.resolve()
    .then(() => handler())
    .catch(() => {
      // Un error de sincronización al cerrar nunca debe impedir el cierre de la ventana (RF-104).
    });
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/**
 * Adaptador de escritorio (Tauri) para `WindowClosePort` (RF-104).
 * Intercepta `close-requested`, espera al manejador hasta `timeoutMs` y re-solicita `win.close()`
 * marcando el siguiente evento con `bypassNextClose` para dejar pasar el cierre nativo (o el ocultado
 * a bandeja de `main.rs`) sin entrar en bucle infinito.
 */
export class TauriWindowClose implements WindowClosePort {
  constructor(private readonly win: TauriCloseWindow) {}

  onBeforeClose(handler: () => Promise<void> | void, options?: { timeoutMs?: number }): () => void {
    const timeoutMs = Math.max(0, options?.timeoutMs ?? DEFAULT_WINDOW_CLOSE_TIMEOUT_MS);
    let disposed = false;
    let inFlight = false;
    let bypassNextClose = false;
    let unlisten: (() => void) | null = null;

    void this.win
      .onCloseRequested(async (event) => {
        if (disposed) return;
        if (bypassNextClose) {
          // Segunda pasada tras `win.close()`: no llamamos `preventDefault()` para que Rust/SO concluyan.
          bypassNextClose = false;
          return;
        }
        event.preventDefault();
        if (inFlight) return;
        inFlight = true;
        try {
          await runBounded(handler, timeoutMs);
        } finally {
          inFlight = false;
        }
        if (disposed) return;
        bypassNextClose = true;
        try {
          await this.win.close();
        } catch {
          bypassNextClose = false;
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {
        // Sin listener disponible en el entorno actual; degradación segura.
      });

    return () => {
      if (disposed) return;
      disposed = true;
      const fn = unlisten;
      unlisten = null;
      fn?.();
    };
  }
}
