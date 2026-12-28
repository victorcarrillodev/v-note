import * as Y from "yjs";
import { appError, err, ok, type AppError, type Clock, type Result } from "@vnote/shared";
import type { SnapshotRepo } from "../ports/snapshotRepo";
import { MAX_SNAPSHOTS_PER_PAGE, shouldSnapshot, type SnapshotInfo } from "../domain/snapshots";
import { fromYjs } from "../../blocks/domain/fromYjs";
import { blocksToPlainText } from "../../search/domain/plainText";

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Historial de versiones por página (spec 015, RF-12, RF-13, RF-15). */
export class HistoryService {
  constructor(
    private repo: SnapshotRepo,
    private clock: Clock,
    /** Un fallo del historial se informa aquí y nunca rompe el guardado de la página. */
    private onError: (e: unknown) => void = () => {},
  ) {}

  /**
   * Tras guardar una página: instantánea nueva solo si pasaron 10 minutos y el contenido no es idéntico a la última; luego poda a 50.
   * `read` es perezoso para no codificar el documento en cada guardado (se guarda cada ~300 ms al escribir).
   */
  async onPageSaved(pageId: string, read: () => Uint8Array): Promise<void> {
    try {
      const last = (await this.repo.list(pageId))[0];
      if (!shouldSnapshot(last?.createdAt ?? null, this.clock.now())) return;
      const content = read();
      const prev = last ? await this.repo.get(last.id) : null;
      if (prev && sameBytes(prev.content, content)) return;
      await this.repo.add(pageId, content);
      await this.repo.deleteOld(pageId, MAX_SNAPSHOTS_PER_PAGE);
    } catch (e) {
      this.onError(e);
    }
  }

  /**
   * RF-103: guarda una versión desplazada al combinar o resolver un conflicto sin aplicar el límite de 10 minutos.
   * Solo omite el guardado si la instantánea inmediatamente anterior tiene los mismos bytes y el mismo origen.
   */
  async recordConflictVersion(
    pageId: string,
    content: Uint8Array,
    meta: { sourceDeviceName: string; sourceKind: "sync_merge" | "conflict_resolution"; createdAt?: number },
  ): Promise<Result<SnapshotInfo | null, AppError>> {
    try {
      const last = (await this.repo.list(pageId))[0];
      if (last && last.sourceDeviceName === meta.sourceDeviceName && last.sourceKind === meta.sourceKind) {
        const prev = await this.repo.get(last.id);
        if (prev && sameBytes(prev.content, content)) return ok(null);
      }
      const saved = await this.repo.add(pageId, content, {
        createdAt: meta.createdAt ?? this.clock.now(),
        sourceDeviceName: meta.sourceDeviceName,
        sourceKind: meta.sourceKind,
      });
      await this.repo.deleteOld(pageId, MAX_SNAPSHOTS_PER_PAGE);
      const { content: _content, ...info } = saved;
      return ok(info);
    } catch (e) {
      this.onError(e);
      return err(appError("STORAGE", "No se pudo guardar la versión de conflicto", { pageId, cause: String(e) }));
    }
  }

  /** RF-14: versiones de la página, de la más nueva a la más vieja. */
  list(pageId: string): Promise<SnapshotInfo[]> {
    return this.repo.list(pageId);
  }

  /** RF-14: vista previa de solo lectura de una versión, como texto plano (null si no existe). */
  async previewText(snapshotId: string): Promise<string | null> {
    const snap = await this.repo.get(snapshotId);
    if (!snap) return null;
    const doc = new Y.Doc();
    Y.applyUpdate(doc, snap.content);
    return blocksToPlainText(fromYjs(doc.getXmlFragment("doc")));
  }

  /**
   * RF-15: guarda primero el estado actual como instantánea y después reemplaza el contenido de `current` por el de la versión.
   * Devuelve la actualización Yjs resultante para persistirla por el guardado normal. Si no puede guardar el estado actual, no toca nada.
   */
  async restore(pageId: string, snapshotId: string, current: Y.Doc): Promise<Result<Uint8Array>> {
    try {
      const target = await this.repo.get(snapshotId);
      if (!target || target.pageId !== pageId) return err(appError("NOT_FOUND", "La versión no existe", { pageId, snapshotId }));
      const now = Y.encodeStateAsUpdate(current);
      const last = (await this.repo.list(pageId))[0];
      const prev = last ? await this.repo.get(last.id) : null;
      // Si el estado actual ya es la última versión, no se duplica.
      if (!prev || !sameBytes(prev.content, now)) {
        await this.repo.add(pageId, now);
        await this.repo.deleteOld(pageId, MAX_SNAPSHOTS_PER_PAGE);
      }
      const old = new Y.Doc();
      Y.applyUpdate(old, target.content);
      const updates: Uint8Array[] = [];
      const capture = (u: Uint8Array) => updates.push(u);
      current.on("update", capture);
      try {
        current.transact(() => {
          const frag = current.getXmlFragment("doc");
          frag.delete(0, frag.length);
          // El editor (y-prosemirror) solo crea XmlElement y XmlText; no hay XmlHook que copiar.
          const nodes = old.getXmlFragment("doc").toArray().filter((n): n is Y.XmlElement | Y.XmlText => !(n instanceof Y.XmlHook));
          frag.insert(0, nodes.map((n) => n.clone()));
        });
      } finally {
        current.off("update", capture);
      }
      return ok(Y.mergeUpdates(updates));
    } catch (e) {
      return err(appError("STORAGE", "No se pudo restaurar la versión", { pageId, snapshotId, cause: String(e) }));
    }
  }
}
