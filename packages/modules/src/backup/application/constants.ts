import { brand } from "@vnote/shared";

/** Nombre de la carpeta de respaldo local por defecto; deriva del nombre del producto (único punto de configuración). */
export const BACKUP_DIR_NAME = `${brand.name}-backup`;

let backupPath: string | null = null;

/** La capa adaptador (escritorio) fija aquí la ruta absoluta resuelta en el sistema; el núcleo no conoce rutas de plataforma. */
export function setBackupPath(path: string | null): void {
  backupPath = path;
}

/** Carpeta de respaldo local por defecto, o `null` si la plataforma no la ha resuelto (web: se elige a mano). */
export function getBackupPath(): string | null {
  return backupPath;
}
