import { appError, err, ok, type Clock, type Result } from "@vnote/shared";
import type { RollbackMeta, RollbackStore } from "../ports/rollbackPort";
import { splitUnifiedBackup } from "./restoreAll";

const DEFAULT_KEEP_LAST = 5;
let rollbackSeq = 0;

function isResult(v: unknown): v is Result<unknown> {
  return typeof v === "object" && v !== null && "ok" in v && typeof (v as { ok: unknown }).ok === "boolean";
}

/** Calcula un resumen aproximado (espacios y páginas) a partir de los archivos de un respaldo unificado. */
export function summarizeSnapshotFiles(files: Map<string, Uint8Array>): { workspaceCount: number; pageCount: number } {
  const split = splitUnifiedBackup(files);
  const workspaceCount = split.ok ? split.value.workspaces.length : 0;
  let pageCount = 0;
  for (const path of files.keys()) {
    if (/^workspaces\/[^/]+\/data\/[^/]+\.json$/.test(path)) pageCount++;
  }
  return { workspaceCount, pageCount };
}

/**
 * Crea un punto de seguridad local antes de una operación destructiva y poda los antiguos.
 */
export async function createSafetyRollback(opts: {
  store: RollbackStore;
  files: Map<string, Uint8Array>;
  summary?: { workspaceCount: number; pageCount: number };
  reason: string;
  clock: Clock;
  keepLast?: number;
}): Promise<Result<RollbackMeta>> {
  const createdAt = opts.clock.now();
  const id = `rb-${createdAt}-${String(++rollbackSeq).padStart(4, "0")}`;
  const summary = opts.summary ?? summarizeSnapshotFiles(opts.files);
  const meta: RollbackMeta = {
    id,
    createdAt,
    reason: opts.reason,
    workspaceCount: summary.workspaceCount,
    pageCount: summary.pageCount,
  };

  try {
    await opts.store.save(meta, opts.files);
    await opts.store.prune(opts.keepLast ?? DEFAULT_KEEP_LAST);
    return ok(meta);
  } catch (e) {
    return err(
      appError("STORAGE", "No se pudo guardar el punto de seguridad local", {
        reason: e instanceof Error ? e.message : String(e),
      }),
    );
  }
}

/**
 * Recupera el último punto de seguridad local (o el indicado por `rollbackId`),
 * valida su estructura antes de aplicarlo y ejecuta `applySnapshot`.
 */
export async function restoreLatestRollback(opts: {
  store: RollbackStore;
  applySnapshot: (files: Map<string, Uint8Array>) => Promise<Result<unknown> | void>;
  rollbackId?: string;
}): Promise<Result<{ meta: RollbackMeta }>> {
  const latest = await opts.store.latest();
  let meta: RollbackMeta | null = null;
  if (opts.rollbackId !== undefined) {
    meta = latest && latest.id === opts.rollbackId ? latest : null;
  } else {
    if (!latest) return err(appError("NOT_FOUND", "No hay ningún punto de seguridad local disponible"));
    meta = latest;
  }

  const targetId = opts.rollbackId ?? meta!.id;
  const files = await opts.store.load(targetId);
  if (!files) {
    return err(appError("NOT_FOUND", "No se encontró el punto de seguridad indicado", { id: targetId }));
  }
  if (files.size === 0) {
    return err(appError("INVALID", "El punto de seguridad local está vacío", { id: targetId }));
  }

  const split = splitUnifiedBackup(files);
  if (!split.ok) return split;

  const finalMeta: RollbackMeta = meta ?? {
    id: targetId,
    createdAt: 0,
    reason: "",
    ...summarizeSnapshotFiles(files),
  };

  try {
    const applied = await opts.applySnapshot(files);
    if (isResult(applied) && !applied.ok) return applied;
    return ok({ meta: finalMeta });
  } catch (e) {
    return err(
      appError("STORAGE", "No se pudo aplicar el punto de seguridad local", {
        reason: e instanceof Error ? e.message : String(e),
      }),
    );
  }
}
