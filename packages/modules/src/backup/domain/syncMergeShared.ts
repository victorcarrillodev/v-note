import {
  type RemoteManifest,
  type Tombstone,
} from "./destination";

// Tipos y utilidades comunes de la fusión a tres vías (spec 013, T-008: movido sin cambios desde syncMerge.ts).
export const SUPPORTED_SYNC_FORMAT_VERSION = 2;

export type SyncDeviceInfo = {
  deviceId: string;
  deviceName: string;
};

export type ConflictCopy = {
  workspaceId: string;
  originalPageId: string;
  conflictPageId: string;
  conflictPath: string;
  title: string;
  sourceDeviceName: string;
  conflictAt: number;
  bytes: Uint8Array;
};

export type SyncWarning = {
  path: string;
  kind: "CORRUPT_REMOTE_FILE";
  message: string;
};

export type MergeInput = {
  base: RemoteManifest | null;
  localFiles: Map<string, Uint8Array>;
  localTombstones: readonly Tombstone[];
  remoteManifest: RemoteManifest;
  remoteFiles: Map<string, Uint8Array>;
  device: SyncDeviceInfo;
  nowMs: number;
  supportedFormatVersion?: number;
};

export type MergePlan = {
  /** Archivos locales con los que se calculó el plan: permite conservar lo que cambió mientras corría la sincronización. */
  localFiles?: ReadonlyMap<string, Uint8Array>;
  toApplyLocally: Map<string, Uint8Array>;
  toDeleteLocally: string[];
  toUpload: Map<string, Uint8Array>;
  toRemoveRemotely: string[];
  mergedTombstones: Tombstone[];
  conflicts: ConflictCopy[];
  warnings: SyncWarning[];
};

export const enc = new TextEncoder();
export const utf8Decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export const PAGE_PATH_RE = /^workspaces\/([^/]+)\/data\/([^/]+)\.json$/;
export const DB_PATH_RE = /^workspaces\/([^/]+)\/databases\/([^/]+)\.json$/;
export const WS_PREFIX_RE = /^workspaces\/([^/]+)\/(.+)$/;

export type JsonObject = Record<string, unknown>;

export function isRecord(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function tryParseJsonObject(bytes: Uint8Array): { ok: true; value: JsonObject } | { ok: false; message: string } {
  try {
    const parsed: unknown = JSON.parse(utf8Decoder.decode(bytes));
    if (!isRecord(parsed)) {
      return { ok: false, message: "El archivo JSON no contiene un objeto raíz válido" };
    }
    return { ok: true, value: parsed };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "JSON remoto inválido",
    };
  }
}

export function parseUpdatedAt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatConflictDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function shouldRemoteWin(
  localUpdatedAt: number,
  remoteUpdatedAt: number,
  localDeviceId: string,
  remoteDeviceId: string,
): boolean {
  if (remoteUpdatedAt !== localUpdatedAt) return remoteUpdatedAt > localUpdatedAt;
  return compareStrings(remoteDeviceId, localDeviceId) > 0;
}

export function remoteDeviceLabel(manifest: RemoteManifest): string {
  return manifest.deviceName ?? manifest.deviceId ?? "Remote";
}

export function pushUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}

export type RecoveredWorkspace = {
  conflictWsId: string;
  name: string;
  meta: JsonObject;
};
