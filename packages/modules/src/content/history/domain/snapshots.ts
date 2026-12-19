// Spec 015 (RF-12, RF-13): reglas puras del historial de versiones por página.

/** Instantánea de una página: estado Yjs completo (`Y.encodeStateAsUpdate`) en un momento dado. */
export type Snapshot = { id: string; pageId: string; createdAt: number; content: Uint8Array };
/** Lo que se lista en el panel de versiones, sin el contenido (puede pesar). */
export type SnapshotInfo = Omit<Snapshot, "content">;

export const SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000;
export const MAX_SNAPSHOTS_PER_PAGE = 50;

/** RF-12: toca instantánea si no hay ninguna o pasaron al menos 10 minutos. Si el reloj retrocedió, también (si no, el historial se congelaría). */
export function shouldSnapshot(last: number | null, now: number): boolean {
  return last === null || now < last || now - last >= SNAPSHOT_INTERVAL_MS;
}

/** RF-13: conserva las `max` más recientes (de la más nueva a la más vieja) y descarta las más antiguas. No muta la lista. */
export function prune<T extends SnapshotInfo>(list: readonly T[], max: number = MAX_SNAPSHOTS_PER_PAGE): T[] {
  return [...list].sort(newestFirst).slice(0, Math.max(0, max));
}

/** Orden único del historial: más reciente primero; a igual fecha, por id para que sea determinista. */
export const newestFirst = (a: SnapshotInfo, b: SnapshotInfo): number => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
