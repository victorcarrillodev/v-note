import type { Tombstone } from "./destination";

export const DEFAULT_TOMBSTONE_RETENTION_DAYS = 90;

const MS_PER_DAY = 86_400_000;

export type TombstoneDecision = "none" | "delete" | "preserve_conflict";

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function pickPreferredTombstone(current: Tombstone, candidate: Tombstone): Tombstone {
  if (candidate.deletedAt > current.deletedAt) return candidate;
  if (candidate.deletedAt < current.deletedAt) return current;
  return compareStrings(candidate.deviceId, current.deviceId) > 0 ? candidate : current;
}

/**
 * Une lápidas locales y remotas por `(kind, id)`, conservando la eliminación más reciente
 * (desempate determinista por `deviceId`), podando entradas vencidas y ordenando por `kind`, `id`.
 */
export function mergeTombstones(
  local: readonly Tombstone[],
  remote: readonly Tombstone[],
  nowMs: number,
  retentionDays: number = DEFAULT_TOMBSTONE_RETENTION_DAYS,
): Tombstone[] {
  const byKey = new Map<string, Tombstone>();
  const maxAgeMs = retentionDays * MS_PER_DAY;

  for (const entry of [...local, ...remote]) {
    const key = `${entry.kind}:${entry.id}`;
    const existing = byKey.get(key);
    byKey.set(key, existing ? pickPreferredTombstone(existing, entry) : entry);
  }

  const kept: Tombstone[] = [];
  for (const entry of byKey.values()) {
    if (nowMs - entry.deletedAt <= maxAgeMs) {
      kept.push(entry);
    }
  }

  kept.sort((a, b) => compareStrings(a.kind, b.kind) || compareStrings(a.id, b.id));
  return kept;
}

/**
 * Evalúa qué hacer con una entidad local frente a las lápidas remotas/combinadas.
 * Ante edición offline concurrente gana la conservación (`"preserve_conflict"`).
 */
export function evaluateTombstone(
  tombstones: readonly Tombstone[],
  kind: Tombstone["kind"],
  id: string,
  localUpdatedAt: number | null,
  existedInBase: boolean,
  localModifiedSinceBase?: boolean,
): TombstoneDecision {
  void existedInBase;
  const tombstone = tombstones.find((entry) => entry.kind === kind && entry.id === id);
  if (!tombstone) return "none";

  if (localModifiedSinceBase) return "preserve_conflict";
  if (localUpdatedAt !== null && localUpdatedAt > tombstone.deletedAt) {
    return "preserve_conflict";
  }
  return "delete";
}
