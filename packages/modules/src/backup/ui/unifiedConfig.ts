import { getBackupPath } from "@vnote/modules/backup";
import type { DestinationConfig } from "@vnote/modules/backup";
import type { PreferenceStore } from "@vnote/modules/settings/ui";

const KEY = "backup_unified";

/** Configuración del respaldo unificado. Solo datos no sensibles: los tokens viven en el llavero del sistema. */
export type UnifiedConfig = { destination: DestinationConfig; folderPath: string | null; continuous: boolean; /** Cifrado del respaldo (RF-16); la contraseña va al llavero. */ encrypted?: boolean };

/** Se evalúa en cada lectura: la ruta por defecto la fija el adaptador de la plataforma al arrancar. */
const defaults = (): UnifiedConfig => ({ destination: { kind: "local-folder" }, folderPath: getBackupPath(), continuous: false });

export function loadUnifiedConfig(prefs: PreferenceStore): UnifiedConfig {
  try {
    const raw = prefs.get(KEY);
    if (!raw) return defaults();
    const p = JSON.parse(raw) as Partial<UnifiedConfig>;
    return {
      destination: p.destination && typeof p.destination === "object" && "kind" in p.destination ? p.destination : defaults().destination,
      folderPath: typeof p.folderPath === "string" ? p.folderPath : getBackupPath(),
      continuous: p.continuous === true,
      ...(p.encrypted === true ? { encrypted: true } : {}),
    };
  } catch {
    return defaults();
  }
}

export function saveUnifiedConfig(prefs: PreferenceStore, cfg: UnifiedConfig): void {
  prefs.set(KEY, JSON.stringify(cfg));
}

/** Identidad del destino efectivo: ignora lo cosmético (etiqueta de cuenta, nombre de carpeta) y el modo continuo. */
export function destinationIdentityKey(c: UnifiedConfig): string {
  const { accountLabel: _a, folderName: _f, ...dest } = c.destination as Record<string, unknown>;
  return JSON.stringify([dest, c.folderPath]);
}
