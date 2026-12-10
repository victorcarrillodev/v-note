import { appError, err, ok, stableJson, type Result } from "@vnote/shared";
import { sha256Hex } from "./destination";

export const SNAPSHOT_PACKAGE_VERSION = 1;

export type SnapshotPackageFile = {
  path: string;
  sha256: string;
  encoding: "utf8" | "base64";
  data: string;
};

export type SnapshotPackagePayload = {
  packageVersion: typeof SNAPSHOT_PACKAGE_VERSION;
  formatVersion: number;
  createdAt: number;
  files: SnapshotPackageFile[];
};

const enc = new TextEncoder();
const utf8FatalDecoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const invalid = (message: string, details?: Record<string, unknown>) =>
  err(appError("INVALID", message, details));

function tryDecodeTextUtf8(bytes: Uint8Array): string | null {
  try {
    const text = utf8FatalDecoder.decode(bytes);
    // Archivos binarios con bytes de control se codifican en base64; el texto legible va en utf8.
    // eslint-disable-next-line no-control-regex
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) return null;
    return text;
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/**
 * Empaqueta de forma determinista un conjunto de archivos en un JSON UTF-8 portable
 * con verificación SHA-256 por archivo.
 */
export async function encodeSnapshotPackage(
  files: Map<string, Uint8Array>,
  meta: { formatVersion: number; createdAt: number },
): Promise<Uint8Array> {
  const sortedPaths = [...files.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const entries: SnapshotPackageFile[] = [];

  for (const path of sortedPaths) {
    const bytes = files.get(path)!;
    const sha256 = await sha256Hex(bytes);
    const text = tryDecodeTextUtf8(bytes);
    if (text !== null) {
      entries.push({ path, sha256, encoding: "utf8", data: text });
    } else {
      entries.push({ path, sha256, encoding: "base64", data: bytesToBase64(bytes) });
    }
  }

  const payload: SnapshotPackagePayload = {
    packageVersion: SNAPSHOT_PACKAGE_VERSION,
    formatVersion: meta.formatVersion,
    createdAt: meta.createdAt,
    files: entries,
  };
  return enc.encode(stableJson(payload));
}

/**
 * Decodifica y valida un paquete de respaldo manual portable, comprobando versión
 * e integridad SHA-256 de cada archivo.
 */
export async function decodeSnapshotPackage(
  bytes: Uint8Array,
  opts?: { maxSupportedFormatVersion?: number },
): Promise<Result<{ formatVersion: number; createdAt: number; files: Map<string, Uint8Array> }>> {
  let raw: unknown;
  try {
    raw = JSON.parse(utf8FatalDecoder.decode(bytes));
  } catch {
    return invalid("El paquete de respaldo no es un JSON UTF-8 válido");
  }

  if (!isRecord(raw)) return invalid("El paquete de respaldo no tiene una estructura válida");

  if (typeof raw.packageVersion !== "number" || !Number.isInteger(raw.packageVersion)) {
    return invalid("El paquete de respaldo no indica una versión de paquete válida");
  }
  if (raw.packageVersion !== SNAPSHOT_PACKAGE_VERSION) {
    return err(
      appError("UNSUPPORTED_VERSION", "La versión del paquete de respaldo no es compatible", {
        found: raw.packageVersion,
        supported: SNAPSHOT_PACKAGE_VERSION,
      }),
    );
  }

  if (typeof raw.formatVersion !== "number" || !Number.isInteger(raw.formatVersion) || raw.formatVersion < 1) {
    return invalid("El paquete de respaldo no indica un formatVersion válido");
  }
  if (
    opts?.maxSupportedFormatVersion !== undefined &&
    raw.formatVersion > opts.maxSupportedFormatVersion
  ) {
    return err(
      appError("UNSUPPORTED_VERSION", "Este respaldo es de una versión más nueva de la aplicación", {
        found: raw.formatVersion,
        supported: opts.maxSupportedFormatVersion,
      }),
    );
  }

  if (typeof raw.createdAt !== "number" || !Number.isFinite(raw.createdAt)) {
    return invalid("El paquete de respaldo no indica una fecha de creación válida");
  }

  if (!Array.isArray(raw.files)) {
    return invalid("El paquete de respaldo no contiene una lista de archivos válida");
  }

  const files = new Map<string, Uint8Array>();
  for (const item of raw.files) {
    if (
      !isRecord(item) ||
      typeof item.path !== "string" ||
      item.path.length === 0 ||
      typeof item.sha256 !== "string" ||
      typeof item.data !== "string" ||
      (item.encoding !== "utf8" && item.encoding !== "base64")
    ) {
      return invalid("El paquete de respaldo contiene una entrada de archivo inválida");
    }
    if (files.has(item.path)) {
      return invalid(`El paquete de respaldo contiene una ruta duplicada: ${item.path}`);
    }

    const decoded = item.encoding === "utf8" ? enc.encode(item.data) : base64ToBytes(item.data);
    if (!decoded) {
      return invalid(`El archivo ${item.path} tiene codificación base64 inválida`);
    }

    const actualSha256 = await sha256Hex(decoded);
    if (actualSha256 !== item.sha256) {
      return invalid(`El archivo ${item.path} está corrupto (SHA-256 no coincide)`, {
        path: item.path,
      });
    }

    files.set(item.path, decoded);
  }

  return ok({
    formatVersion: raw.formatVersion,
    createdAt: raw.createdAt,
    files,
  });
}
