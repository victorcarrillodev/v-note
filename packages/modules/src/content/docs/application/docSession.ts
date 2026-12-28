import * as Y from "yjs";
import { stableJson } from "@vnote/shared";
import { fromYjs } from "../../blocks/domain/fromYjs";
import type { PageService } from "../../pages/domain/pageService";
import type { DocStore } from "../domain/docStore";
import type { SqlExecutor } from "../../db/ports/sqlStore";

/** Estado de guardado observable (para el indicador de la cabecera). */
export type DocStatusEvent = { type: "edit" } | { type: "saved" } | { type: "failed"; message: string };

export type DocSessionOptions = {
  /** Pausa de escritura antes de guardar (junta varios cambios en una sola fila). */
  debounceMs?: number;
  /** Espera antes de reintentar un guardado fallido. */
  retryMs?: number;
  /** Cada cuántos guardados se compactan las actualizaciones en una instantánea. */
  compactAfter?: number;
  onError?: (message: string) => void;
  /** Se llama al cambiar el documento («edit»), al guardar todo lo pendiente («saved») y si guardar falla («failed»). */
  onStatus?: (e: DocStatusEvent) => void;
};

/**
 * Sesión de edición de una página: observa el documento Yjs y persiste sus cambios automáticamente (RF-4).
 * Nunca descarta cambios: si guardar falla, los conserva y reintenta.
 */
export class DocSession {
  private pending: Uint8Array[] = [];
  private also: ((tx: SqlExecutor) => Promise<void>)[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saving: Promise<void> | null = null;
  private disposed = false;
  private savesSinceCompact = 0;

  private constructor(
    readonly doc: Y.Doc,
    private svc: PageService,
    private docs: DocStore,
    private pageId: string,
    private opts: Required<Omit<DocSessionOptions, "onError" | "onStatus">> & Pick<DocSessionOptions, "onError" | "onStatus">,
  ) {
    doc.on("update", this.onUpdate);
  }

  static async open(svc: PageService, docs: DocStore, pageId: string, options: DocSessionOptions = {}): Promise<DocSession> {
    const loaded = await docs.load(pageId);
    if (!loaded.ok) throw new Error(loaded.error.message);
    const { onError, onStatus, ...rest } = options;
    return new DocSession(loaded.value, svc, docs, pageId, { debounceMs: 300, retryMs: 2000, compactAfter: 200, ...rest, ...(onError ? { onError } : {}), ...(onStatus ? { onStatus } : {}) });
  }

  private onUpdate = (update: Uint8Array, origin: unknown) => {
    if (this.disposed || origin === "remote") return;
    this.pending.push(update);
    this.opts.onStatus?.({ type: "edit" });
    this.schedule(this.opts.debounceMs);
  };

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Indica si hay pulsaciones locales aún sin persistir en SQLite. */
  hasPendingChanges(): boolean {
    return this.pending.length + this.also.length > 0 || this.saving !== null;
  }

  /**
   * RF-105: recarga el contenido desde SQLite tras una sincronización remota sin desmontar el editor.
   * No toca el documento si hay cambios locales pendientes o si los bloques ya coinciden.
   */
  async reloadFromRemote(): Promise<boolean> {
    if (this.disposed || this.hasPendingChanges()) return false;
    const loaded = await this.docs.load(this.pageId);
    if (!loaded.ok || this.disposed || this.hasPendingChanges()) return false;
    const currentFrag = this.doc.getXmlFragment("doc");
    const nextFrag = loaded.value.getXmlFragment("doc");
    if (stableJson(fromYjs(currentFrag)) === stableJson(fromYjs(nextFrag))) return false;
    this.doc.transact(() => {
      currentFrag.delete(0, currentFrag.length);
      const nodes = nextFrag.toArray().filter((n): n is Y.XmlElement | Y.XmlText => !(n instanceof Y.XmlHook));
      currentFrag.insert(0, nodes.map((n) => n.clone()));
    }, "remote");
    return true;
  }

  /** Ejecuta `run` en la misma transacción que guarda lo pendiente: o quedan las dos cosas o ninguna. `false` (y no se ejecuta) si no hay nada pendiente. */
  alongPending(run: (tx: SqlExecutor) => Promise<void>): boolean {
    if (this.pending.length === 0) return false;
    this.also.push(run);
    return true;
  }

  /** Guarda de inmediato lo pendiente. Si falla, lo conserva y reintenta más tarde. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    while (this.saving) await this.saving; // otro `flush` que esperaba lo mismo pudo empezar ya otro guardado
    if (this.pending.length + this.also.length === 0) return;
    this.saving = this.saveBatch().finally(() => { this.saving = null; });
    await this.saving;
  }

  private async saveBatch(): Promise<void> {
    const batch = this.pending.slice();
    const also = this.also.slice();
    const r = await this.svc.saveUpdate(this.pageId, Y.mergeUpdates(batch), async (tx) => { for (const run of also) await run(tx); });
    if (!r.ok) {
      this.opts.onError?.(r.error.message);
      this.opts.onStatus?.({ type: "failed", message: r.error.message });
      if (!this.disposed) this.schedule(this.opts.retryMs);
      return;
    }
    this.pending.splice(0, batch.length);
    this.also.splice(0, also.length);
    if (this.pending.length + this.also.length) this.schedule(this.opts.debounceMs); // llegaron cambios mientras se guardaba
    else this.opts.onStatus?.({ type: "saved" });
    if (++this.savesSinceCompact >= this.opts.compactAfter) {
      this.savesSinceCompact = 0;
      await this.docs.compact(this.pageId);
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    await this.flush();
    this.disposed = true;
    clearTimeout(this.timer);
    this.doc.off("update", this.onUpdate);
  }
}
