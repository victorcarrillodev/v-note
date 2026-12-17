import { appError, err, ok, type ErrorCode, type Result } from "@vnote/shared";
import {
  validateRemoteManifest,
  type BackupDestination,
  type DestinationInfo,
  type DestResult,
  type RemoteManifest,
} from "../domain/destination";
import { FORMAT_VERSION } from "../domain/serialize";
import type { BackupError } from "../ports/http";

// Inspección de un destino sin escribir nada (spec 013, T-009: movido sin cambios desde syncOnboarding.ts).
export type DestinationInspection =
  | { kind: "empty"; info: DestinationInfo }
  | { kind: "unsupported_version"; info: DestinationInfo; manifest: RemoteManifest; message: string }
  | {
      kind: "has_data";
      info: DestinationInfo;
      manifest: RemoteManifest;
      summary: { workspaceCount: number; pageCount: number; updatedAt: number; deviceName?: string };
    };
const WS_META_RE = /^workspaces\/([^/]+)\/workspace\.json$/;
export const WS_DATA_RE = /^workspaces\/([^/]+)\/data\/([^/]+)\.json$/;

export function fromBackupError(e: BackupError): Result<never> {
  const code: ErrorCode =
    e.kind === "UNSUPPORTED_VERSION"
      ? "UNSUPPORTED_VERSION"
      : e.kind === "INVALID"
        ? "INVALID"
        : e.kind === "REF_CONFLICT"
          ? "CONFLICT"
          : "STORAGE";
  return err(appError(code, e.message, { kind: e.kind }));
}

function inferSummaryFromFiles(manifest: RemoteManifest): { workspaceCount: number; pageCount: number } {
  if (manifest.summary) return manifest.summary;
  let workspaceCount = 0;
  let pageCount = 0;
  for (const path of Object.keys(manifest.files)) {
    if (WS_META_RE.test(path)) workspaceCount++;
    else if (WS_DATA_RE.test(path)) pageCount++;
  }
  return { workspaceCount, pageCount };
}

/**
 * Inspecciona un destino de respaldo en modo solo lectura (sin escribir nada)
 * para saber si está vacío, tiene datos compatibles o pertenece a una versión futura.
 */
export async function inspectDestination(
  dest: BackupDestination,
  opts: { supportedFormatVersion?: number; signal?: AbortSignal } = {},
): Promise<DestResult<DestinationInspection>> {
  if (opts.signal?.aborted) {
    return { ok: false, error: { kind: "UNKNOWN", message: "Cancelado", retryable: false } };
  }

  const infoRes = await dest.checkConnection(opts.signal);
  if (!infoRes.ok) return infoRes;
  if (opts.signal?.aborted) {
    return { ok: false, error: { kind: "UNKNOWN", message: "Cancelado", retryable: false } };
  }

  const manRes = await dest.readManifest(opts.signal);
  if (!manRes.ok) return manRes;

  const manifest = manRes.value;
  if (!manifest || Object.keys(manifest.files).length === 0) {
    return ok({ kind: "empty", info: infoRes.value });
  }

  const supported = opts.supportedFormatVersion ?? FORMAT_VERSION;
  const valid = validateRemoteManifest(manifest, supported);
  if (!valid.ok) {
    if (valid.error.kind === "UNSUPPORTED_VERSION") {
      return ok({
        kind: "unsupported_version",
        info: infoRes.value,
        manifest,
        message: valid.error.message,
      });
    }
    return valid;
  }

  const counts = inferSummaryFromFiles(manifest);
  return ok({
    kind: "has_data",
    info: infoRes.value,
    manifest,
    summary: {
      workspaceCount: counts.workspaceCount,
      pageCount: counts.pageCount,
      updatedAt: manifest.updatedAt,
      ...(manifest.deviceName !== undefined ? { deviceName: manifest.deviceName } : {}),
    },
  });
}
