import { appError, err, ok, type Clock, type ErrorCode, type Result } from "@vnote/shared";
import type { BackupDestination, DestResult, RemoteRevision } from "../domain/destination";
import { FORMAT_VERSION } from "../domain/serialize";
import { decodeSnapshotPackage, encodeSnapshotPackage } from "../domain/snapshotPackage";
import type { BackupError } from "../ports/http";
import type { RollbackMeta, RollbackStore } from "../ports/rollbackPort";
import { splitUnifiedBackup } from "./restoreAll";
import { createSafetyRollback, summarizeSnapshotFiles } from "./rollbackService";

export type SnapshotBuilder = () => Promise<Map<string, Uint8Array> | { files: Map<string, Uint8Array> }>;
export type SnapshotApplier = (files: Map<string, Uint8Array>) => Promise<Result<unknown> | void>;

function unwrapFiles(raw: Map<string, Uint8Array> | { files: Map<string, Uint8Array> }): Map<string, Uint8Array> {
  return raw instanceof Map ? raw : raw.files;
}

function isResult(v: unknown): v is Result<unknown> {
  return typeof v === "object" && v !== null && "ok" in v && typeof (v as { ok: unknown }).ok === "boolean";
}

function fromBackupError(e: BackupError): Result<never> {
  const code: ErrorCode =
    e.kind === "UNSUPPORTED_VERSION" ? "UNSUPPORTED_VERSION" : e.kind === "INVALID" ? "INVALID" : "STORAGE";
  return err(appError(code, e.message, { kind: e.kind }));
}

async function applyWithSafetyRollback(opts: {
  files: Map<string, Uint8Array>;
  reason: string;
  rollbackStore: RollbackStore;
  buildCurrentSnapshot: SnapshotBuilder;
  applySnapshot: SnapshotApplier;
  clock: Clock;
}): Promise<Result<RollbackMeta>> {
  const split = splitUnifiedBackup(opts.files);
  if (!split.ok) return split;

  let currentFiles: Map<string, Uint8Array>;
  try {
    currentFiles = unwrapFiles(await opts.buildCurrentSnapshot());
  } catch (e) {
    return err(
      appError("STORAGE", "No se pudo preparar el punto de seguridad local", {
        reason: e instanceof Error ? e.message : String(e),
      }),
    );
  }

  const rb = await createSafetyRollback({
    store: opts.rollbackStore,
    files: currentFiles,
    summary: summarizeSnapshotFiles(currentFiles),
    reason: opts.reason,
    clock: opts.clock,
  });
  if (!rb.ok) return rb;

  try {
    const applied = await opts.applySnapshot(opts.files);
    if (isResult(applied) && !applied.ok) return applied;
    return ok(rb.value);
  } catch (e) {
    return err(
      appError("STORAGE", "No se pudo aplicar la restauración", {
        reason: e instanceof Error ? e.message : String(e),
      }),
    );
  }
}

/** Lista las revisiones disponibles de un destino remoto si este soporta historial de versiones. */
export async function listRemoteRevisions(
  dest: BackupDestination,
  opts?: { limit?: number; signal?: AbortSignal },
): Promise<DestResult<RemoteRevision[]>> {
  if (!dest.listRevisions) {
    return {
      ok: false,
      error: { kind: "INVALID", message: "Este destino no admite historial de versiones", retryable: false },
    };
  }
  return dest.listRevisions(opts);
}

/**
 * Descarga una revisión histórica del destino, valida su integridad antes de tocar nada,
 * guarda un rollback local automático, aplica la restauración y propaga o pausa la sincronización.
 */
export async function restoreFromRevision(opts: {
  dest: BackupDestination;
  revisionId: string;
  rollbackStore: RollbackStore;
  buildCurrentSnapshot: SnapshotBuilder;
  applySnapshot: SnapshotApplier;
  clock: Clock;
  propagateToRemote: boolean;
  onPropagate?: () => Promise<void> | void;
  onPauseSync?: () => Promise<void> | void;
  signal?: AbortSignal;
}): Promise<Result<{ revisionId: string; rollback: RollbackMeta; propagated: boolean }>> {
  if (opts.signal?.aborted) return err(appError("CANCELLED", "Cancelado"));
  if (!opts.dest.downloadRevision) {
    return err(appError("INVALID", "Este destino no admite historial de versiones"));
  }

  const dl = await opts.dest.downloadRevision(opts.revisionId, opts.signal ? { signal: opts.signal } : undefined);
  if (!dl.ok) return fromBackupError(dl.error);
  if (opts.signal?.aborted) return err(appError("CANCELLED", "Cancelado"));

  const rb = await applyWithSafetyRollback({
    files: dl.value,
    reason: "revision-restore",
    rollbackStore: opts.rollbackStore,
    buildCurrentSnapshot: opts.buildCurrentSnapshot,
    applySnapshot: opts.applySnapshot,
    clock: opts.clock,
  });
  if (!rb.ok) return rb;

  if (opts.propagateToRemote) await opts.onPropagate?.();
  else await opts.onPauseSync?.();

  return ok({ revisionId: opts.revisionId, rollback: rb.value, propagated: opts.propagateToRemote });
}

/** Exporta un paquete manual portable del estado actual (determinista con SHA-256 por archivo). */
export async function exportManualSnapshot(opts: {
  buildCurrentSnapshot: SnapshotBuilder;
  formatVersion?: number;
  clock: Clock;
}): Promise<Result<{ bytes: Uint8Array; fileCount: number; createdAt: number }>> {
  const createdAt = opts.clock.now();
  const formatVersion = opts.formatVersion ?? FORMAT_VERSION;
  try {
    const files = unwrapFiles(await opts.buildCurrentSnapshot());
    const bytes = await encodeSnapshotPackage(files, { formatVersion, createdAt });
    return ok({ bytes, fileCount: files.size, createdAt });
  } catch (e) {
    return err(
      appError("STORAGE", "No se pudo exportar el paquete de respaldo", {
        reason: e instanceof Error ? e.message : String(e),
      }),
    );
  }
}

/**
 * Importa un paquete manual portable tras validar checksums, versión y estructura;
 * crea un rollback local automático y aplica el estado sin desconectar el destino en la nube.
 */
export async function importManualSnapshot(opts: {
  bytes: Uint8Array;
  rollbackStore: RollbackStore;
  buildCurrentSnapshot: SnapshotBuilder;
  applySnapshot: SnapshotApplier;
  clock: Clock;
  maxSupportedFormatVersion?: number;
}): Promise<Result<{ formatVersion: number; createdAt: number; rollback: RollbackMeta }>> {
  const decoded = await decodeSnapshotPackage(
    opts.bytes,
    opts.maxSupportedFormatVersion !== undefined
      ? { maxSupportedFormatVersion: opts.maxSupportedFormatVersion }
      : undefined,
  );
  if (!decoded.ok) return decoded;

  const rb = await applyWithSafetyRollback({
    files: decoded.value.files,
    reason: "manual-snapshot-import",
    rollbackStore: opts.rollbackStore,
    buildCurrentSnapshot: opts.buildCurrentSnapshot,
    applySnapshot: opts.applySnapshot,
    clock: opts.clock,
  });
  if (!rb.ok) return rb;

  return ok({
    formatVersion: decoded.value.formatVersion,
    createdAt: decoded.value.createdAt,
    rollback: rb.value,
  });
}
