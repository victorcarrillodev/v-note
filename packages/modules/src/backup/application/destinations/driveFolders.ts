import { err, ok } from "@vnote/shared";
import type { BackupError, FetchLike } from "./githubClient";
import {
  type DestResult,
} from "../../domain/destination";

// Carpeta dedicada de respaldo en Google Drive (spec 013, T-009: movido sin cambios desde googleDriveDestination.ts).

export function mapDriveError(status: number, body: string): BackupError {
  if (status === 403 && /storageQuotaExceeded|quotaExceeded/i.test(body)) {
    return { kind: "QUOTA_EXCEEDED", message: "La cuota de almacenamiento de Google Drive está llena", retryable: false };
  }
  if (status === 401 || status === 403) return { kind: "AUTH", message: "Sesión de Google Drive expirada o sin permisos", retryable: false };
  if (status === 429) return { kind: "RATE_LIMIT", message: "Límite de peticiones de Google Drive alcanzado", retryable: true };
  if (status >= 500) return { kind: "SERVER", message: `Error de Google Drive (${status})`, retryable: true };
  return { kind: "UNKNOWN", message: body || `Error HTTP ${status}`, retryable: false };
}

export type DriveFolder = { id: string; name: string };


/** Busca o crea una carpeta dedicada en la raíz de Google Drive para guardar los respaldos sin ensuciar la raíz. */
export async function ensureDriveBackupFolder(
  fetch: FetchLike,
  accessToken: string,
  name = "v-note-backup",
): Promise<DestResult<DriveFolder>> {
  try {
    const safeName = name.replace(/'/g, "\\'");
    const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${safeName}' and trashed=false`);
    const headers = { Authorization: `Bearer ${accessToken}` };
    const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`, { headers });
    if (listRes.status < 200 || listRes.status >= 300) return err(mapDriveError(listRes.status, await listRes.text()));
    const existing = ((await listRes.json()) as { files?: { id: string; name: string }[] }).files?.[0];
    if (existing?.id) return ok({ id: existing.id, name: existing.name || name });

    const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }),
    });
    if (createRes.status < 200 || createRes.status >= 300) return err(mapDriveError(createRes.status, await createRes.text()));
    const created = (await createRes.json()) as { id: string; name: string };
    return ok({ id: created.id, name: created.name || name });
  } catch (e) {
    return err({ kind: "OFFLINE", message: e instanceof Error ? e.message : String(e), retryable: true });
  }
}
