import { useEffect, type ReactNode } from "react";
import { applyAppearance, loadAppearance, useStorageSync } from "@vnote/modules/settings/ui";
import { applyTheme } from "@vnote/modules/settings/ui";
import type { PreferenceStore } from "@vnote/modules/settings/ui";

/** Para ventanas secundarias (captura, recordatorio): aplican tema, tipografía y densidad del dispositivo y siguen sus cambios. */
export function SyncedAppearance({ preferences, children }: { preferences: PreferenceStore; children: ReactNode }) {
  useStorageSync(preferences);
  useEffect(() => {
    const dark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(document.documentElement, preferences.get("theme"), dark);
    applyAppearance(document.documentElement, loadAppearance(preferences));
  }, [preferences]);
  return <>{children}</>;
}
