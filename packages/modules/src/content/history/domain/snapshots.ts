// Spec 015 (RF-12, RF-13) y Spec 018 (RF-103): reglas puras del historial de versiones por página.

/** Origen de una instantánea: automática (cada 10 min) o desplazada al combinar/resolver un conflicto. */
export type SnapshotSourceKind = "auto" | "sync_merge" | "conflict_resolution";

/** Instantánea de una página: estado Yjs completo (`Y.encodeStateAsUpdate`) en un momento dado. */
export type Snapshot = {
  id: string;
  pageId: string;
  createdAt: number;
  content: Uint8Array;
  sourceDeviceName?: string | null;
  sourceKind?: SnapshotSourceKind | null;
};
/** Lo que se lista en el panel de versiones, sin el contenido (puede pesar). */
export type SnapshotInfo = Omit<Snapshot, "content">;

export const SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000;
export const MAX_SNAPSHOTS_PER_PAGE = 50;

/** RF-12: toca instantánea si no hay ninguna o pasaron al menos 10 minutos. Si el reloj retrocedió, también (si no, el historial se congelaría). */
export function shouldSnapshot(last: number | null, now: number): boolean {
  return last === null || now < last || now - last >= SNAPSHOT_INTERVAL_MS;
}

const isConflictSnapshot = (s: SnapshotInfo): boolean =>
  s.sourceKind === "sync_merge" || s.sourceKind === "conflict_resolution";

/**
 * RF-13 y RF-103: conserva hasta `max` instantáneas (de la más nueva a la más vieja).
 * Al superar el tope, protege hasta la mitad del cupo para instantáneas recientes de conflicto/combinación
 * para que las automáticas no desplacen versiones recuperables de otro equipo. No muta la lista.
 */
export function prune<T extends SnapshotInfo>(list: readonly T[], max: number = MAX_SNAPSHOTS_PER_PAGE): T[] {
  const limit = Math.max(0, max);
  if (limit === 0) return [];
  const sorted = [...list].sort(newestFirst);
  if (sorted.length <= limit) return sorted;
  const protectedConflicts = sorted.filter(isConflictSnapshot).slice(0, Math.floor(limit / 2));
  const keepIds = new Set(protectedConflicts.map((s) => s.id));
  for (const s of sorted) {
    if (keepIds.size >= limit) break;
    keepIds.add(s.id);
  }
  return sorted.filter((s) => keepIds.has(s.id));
}

/** Orden único del historial: más reciente primero; a igual fecha, por id para que sea determinista. */
export const newestFirst = (a: SnapshotInfo, b: SnapshotInfo): number => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
