import type { WindowClosePort } from "@vnote/modules/backup";

/** Subconjunto mínimo de `EventTarget` para `window` y `document` (facilita pruebas unitarias). */
export interface WebEventTargetLike {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface WebDocumentLike extends WebEventTargetLike {
  readonly visibilityState: DocumentVisibilityState;
}

/**
 * Adaptador web para `WindowClosePort` (RF-104).
 * En navegadores no es posible bloquear el cierre de la pestaña; dispara el manejador en best-effort
 * al ocultarse la pestaña (`visibilitychange` → `hidden`) o descargarse (`pagehide`), deduplicado
 * por ciclo de ocultado para evitar doble ejecución cuando ambos eventos llegan seguidos.
 */
export class WebWindowClose implements WindowClosePort {
  private readonly win: WebEventTargetLike | null;
  private readonly doc: WebDocumentLike | null;

  constructor(win?: WebEventTargetLike | null, doc?: WebDocumentLike | null) {
    this.win = win === undefined ? (typeof globalThis.window !== "undefined" ? globalThis.window : null) : win;
    this.doc = doc === undefined ? (typeof globalThis.document !== "undefined" ? globalThis.document : null) : doc;
  }

  onBeforeClose(handler: () => Promise<void> | void, _options?: { timeoutMs?: number }): () => void {
    let disposed = false;
    let triggeredInCycle = false;

    const fireOnce = () => {
      if (disposed || triggeredInCycle) return;
      triggeredInCycle = true;
      try {
        void Promise.resolve(handler()).catch(() => {
          // Best-effort en web: nunca bloquear ni lanzar errores no capturados al cerrar la pestaña.
        });
      } catch {
        // Error síncrono absorbido en best-effort.
      }
    };

    const onPageHide = () => {
      fireOnce();
    };

    const onPageShow = () => {
      triggeredInCycle = false;
    };

    const onVisibilityChange = () => {
      if (!this.doc) return;
      if (this.doc.visibilityState === "hidden") fireOnce();
      else triggeredInCycle = false;
    };

    this.win?.addEventListener("pagehide", onPageHide);
    this.win?.addEventListener("pageshow", onPageShow);
    this.doc?.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (disposed) return;
      disposed = true;
      this.win?.removeEventListener("pagehide", onPageHide);
      this.win?.removeEventListener("pageshow", onPageShow);
      this.doc?.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }
}
