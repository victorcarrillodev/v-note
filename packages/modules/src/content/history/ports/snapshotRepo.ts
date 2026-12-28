import type { Snapshot, SnapshotInfo, SnapshotSourceKind } from "../domain/snapshots";

/** Metadatos opcionales al registrar una instantánea (p. ej. versión desplazada de otro equipo). */
export type SnapshotAddMeta = {
  createdAt?: number;
  sourceDeviceName?: string | null;
  sourceKind?: SnapshotSourceKind | null;
};

/** Puerto de persistencia del historial de versiones por página (spec 015, RF-12, RF-13; spec 018, RF-103). */
export interface SnapshotRepo {
  /** Guarda una instantánea nueva con la hora del reloj (o `meta.createdAt`). Falla si la página no existe. */
  add(pageId: string, content: Uint8Array, meta?: SnapshotAddMeta): Promise<Snapshot>;
  /** Instantáneas de la página, de la más nueva a la más vieja, sin contenido. */
  list(pageId: string): Promise<SnapshotInfo[]>;
  get(id: string): Promise<Snapshot | null>;
  /** Borra las más antiguas de la página y deja solo hasta `keep` instantáneas. Devuelve cuántas borró. */
  deleteOld(pageId: string, keep: number): Promise<number>;
}
