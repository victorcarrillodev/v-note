export type ShortcutPlatform = "mac" | "other";

/**
 * Divide una combinación de teclas (p. ej. "Ctrl + Shift + P" o "Mod+K") en teclas individuales.
 * Conserva todas las teclas literales excepto el alias explícito "Mod" (⌘ en Mac, Ctrl en otros).
 * Soporta la tecla "+" literal cuando se escribe al final (p. ej. "Ctrl++").
 */
export function parseShortcutKeys(raw: string, platform: ShortcutPlatform = "other"): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Reemplaza "++" o un "+" final tras otro "+" por un marcador temporal para no perder la tecla "+" literal.
  const PLUS_MARKER = "\u0000PLUS\u0000";
  const normalized = trimmed.replace(/\+\s*\+$/g, `+${PLUS_MARKER}`).replace(/^\+$/, PLUS_MARKER);
  const parts = normalized
    .split("+")
    .map((p) => (p.trim() === PLUS_MARKER ? "+" : p.trim()))
    .filter(Boolean);

  return parts.map((k) => (k.toLowerCase() === "mod" ? (platform === "mac" ? "⌘" : "Ctrl") : k));
}

/** Formatea una combinación para exportación HTML/Markdown con etiquetas <kbd> por tecla. */
export function formatShortcutKbd(raw: string, escapeFn: (s: string) => string, platform: ShortcutPlatform = "other"): string {
  const keys = parseShortcutKeys(raw, platform);
  if (keys.length === 0) return "";
  return keys.map((k) => `<kbd>${escapeFn(k)}</kbd>`).join("+");
}
