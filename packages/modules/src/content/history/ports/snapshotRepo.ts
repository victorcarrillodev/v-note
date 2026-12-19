import type { Snapshot, SnapshotInfo } from "../domain/snapshots";

/** Puerto de persistencia del historial de versiones por página (spec 015, RF-12, RF-13). */
export interface SnapshotRepo {
  /** Guarda una instantánea nueva con la hora del reloj. Falla si la página no existe. */
  add(pageId: string, content: Uint8Array): Promise<Snapshot>;
  /** Instantáneas de la página, de la más nueva a la más vieja, sin contenido. */
  list(pageId: string): Promise<SnapshotInfo[]>;
  get(id: string): Promise<Snapshot | null>;
  /** Borra las más antiguas de la página y deja solo las `keep` más recientes. Devuelve cuántas borró. */
  deleteOld(pageId: string, keep: number): Promise<number>;
}
