import type { Platform } from "@vnote/shared/design";
export type { Platform };

const KEYS = { ArrowUp: "↑", ArrowDown: "↓", Backspace: "⌫" };
const MAC = { Mod: "⌘", Alt: "⌥", Shift: "⇧", ...KEYS };
const OTHER = { Mod: "Ctrl", ...KEYS };

/** Muestra un atajo según la plataforma: ⌘⌥⇧ en macOS, Ctrl+Alt+Mayús en el resto. `t` da el nombre de las teclas en el idioma de la interfaz. */
export function formatCombo(combo: string | null, platform: Platform, t: (key: string) => string): string {
  if (!combo) return "";
  const mac = platform === "mac";
  const names: Record<string, string> = { Shift: t("settings.keys.shift"), Space: t("settings.keys.space"), ...(mac ? MAC : OTHER) };
  return combo.split("+").map((p) => names[p] ?? p).join(mac ? "" : "+");
}

const ARIA: Record<string, (p: Platform) => string> = { Mod: (p) => (p === "mac" ? "Meta" : "Control"), Alt: () => "Alt", Shift: () => "Shift" };

/** Valor válido de `aria-keyshortcuts` (nombres de modificadores de ARIA) para un atajo. */
export function toAriaShortcut(combo: string | null, platform: Platform): string {
  if (!combo) return "";
  return combo.split("+").map((p) => ARIA[p]?.(platform) ?? p).join("+");
}
