export interface LinkSettings { fetchPreview: boolean }

/** Apagado por defecto: sin ajuste explícito no se contacta ningún sitio (RF-5, AGENTS.md). */
export const DEFAULT_LINK_SETTINGS: LinkSettings = { fetchPreview: false };

export function parseLinkSettings(raw: string | null): LinkSettings {
  try {
    const p = JSON.parse(raw ?? "null") as { fetchPreview?: unknown } | null;
    return { fetchPreview: p?.fetchPreview === true };
  } catch { return { ...DEFAULT_LINK_SETTINGS }; }
}

export const serializeLinkSettings = (s: LinkSettings): string => JSON.stringify({ fetchPreview: s.fetchPreview });
