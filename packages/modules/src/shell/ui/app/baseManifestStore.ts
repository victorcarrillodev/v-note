import type { BaseManifestStore, SyncedBaseManifest } from "@vnote/modules/backup";
import { destinationIdentityKey, loadUnifiedConfig } from "@vnote/modules/backup/ui";
import type { PreferenceStore } from "@vnote/modules/settings/ui";

const BASE_MANIFEST_KEY = "backup_base_manifest";

/** Último manifiesto sincronizado, guardado en preferencias y atado al destino vigente: si cambia el destino, no se reutiliza. */
export function createBaseManifestStore(preferences: PreferenceStore): BaseManifestStore {
  return {
    load: () => {
      try {
        const raw = preferences.get(BASE_MANIFEST_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { key?: string; manifest?: SyncedBaseManifest };
        if (parsed?.key !== destinationIdentityKey(loadUnifiedConfig(preferences))) return null;
        return parsed.manifest ?? null;
      } catch {
        return null;
      }
    },
    save: (manifest) => {
      if (!manifest) {
        preferences.set(BASE_MANIFEST_KEY, "");
        return;
      }
      preferences.set(
        BASE_MANIFEST_KEY,
        JSON.stringify({ key: destinationIdentityKey(loadUnifiedConfig(preferences)), manifest }),
      );
    },
  };
}
