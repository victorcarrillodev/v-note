/** Claves de preferencias portables entre dispositivos (lista blanca estricta). */
export const PORTABLE_PREFERENCE_KEYS = [
  "theme",
  "accent",
  "lang",
  "font",
  "density",
  "editorPrefs",
  "unsplashEnabled",
  "spellAutoCorrectSkip",
  "savedAccents",
] as const;

export type PortablePreferenceKey = (typeof PORTABLE_PREFERENCE_KEYS)[number];

export type PortablePrefEntry = {
  value: unknown;
  updatedAt: number;
  deviceId: string;
};

export type PortablePreferencesPayload = {
  version: 2;
  entries: Partial<Record<PortablePreferenceKey, PortablePrefEntry>>;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const hasOwn = (obj: Record<string, unknown>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key);

/**
 * Extrae únicamente las preferencias portables permitidas desde un diccionario arbitrario.
 * Nunca incluye secretos, tokens, `backup_unified`, rutas locales ni estado de ventana.
 */
export function extractPortablePreferences(
  raw: Record<string, unknown>,
  nowMs: number,
  deviceId: string,
): PortablePreferencesPayload {
  const entries: Partial<Record<PortablePreferenceKey, PortablePrefEntry>> = {};
  for (const key of PORTABLE_PREFERENCE_KEYS) {
    if (!hasOwn(raw, key)) continue;
    const value = raw[key];
    if (value === undefined) continue;
    entries[key] = { value, updatedAt: nowMs, deviceId };
  }
  return { version: 2, entries };
}

/**
 * Interpreta preferencias portables tanto en formato `version: 2` como en formato plano legado,
 * filtrando siempre por `PORTABLE_PREFERENCE_KEYS`.
 */
export function parsePortablePreferences(
  raw: unknown,
  fallbackUpdatedAt = 0,
  fallbackDeviceId = "",
): PortablePreferencesPayload {
  const entries: Partial<Record<PortablePreferenceKey, PortablePrefEntry>> = {};
  if (!isRecord(raw)) return { version: 2, entries };

  if (raw.version === 2) {
    if (!isRecord(raw.entries)) return { version: 2, entries };
    for (const key of PORTABLE_PREFERENCE_KEYS) {
      if (!hasOwn(raw.entries, key)) continue;
      const candidate = raw.entries[key];
      if (!isRecord(candidate) || !hasOwn(candidate, "value") || candidate.value === undefined) continue;
      const updatedAt =
        typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt)
          ? candidate.updatedAt
          : fallbackUpdatedAt;
      const deviceId = typeof candidate.deviceId === "string" ? candidate.deviceId : fallbackDeviceId;
      entries[key] = { value: candidate.value, updatedAt, deviceId };
    }
    return { version: 2, entries };
  }

  for (const key of PORTABLE_PREFERENCE_KEYS) {
    if (!hasOwn(raw, key)) continue;
    const value = raw[key];
    if (value === undefined) continue;
    entries[key] = { value, updatedAt: fallbackUpdatedAt, deviceId: fallbackDeviceId };
  }
  return { version: 2, entries };
}

function pickLwwEntry(a: PortablePrefEntry, b: PortablePrefEntry): PortablePrefEntry {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  return a.deviceId >= b.deviceId ? a : b;
}

/**
 * Fusiona dos cargas de preferencias portables usando LWW por clave (`updatedAt`,
 * desempatado deterministamente por el `deviceId` mayor lexicográficamente).
 */
export function mergePortablePreferences(
  local: PortablePreferencesPayload,
  remote: PortablePreferencesPayload,
): PortablePreferencesPayload {
  const entries: Partial<Record<PortablePreferenceKey, PortablePrefEntry>> = {};
  for (const key of PORTABLE_PREFERENCE_KEYS) {
    const a = local.entries[key];
    const b = remote.entries[key];
    if (a && b) entries[key] = pickLwwEntry(a, b);
    else if (a) entries[key] = a;
    else if (b) entries[key] = b;
  }
  return { version: 2, entries };
}

/** Convierte una carga v2 en un diccionario plano clave -> valor. */
export function toFlatPortablePreferences(
  payload: PortablePreferencesPayload,
): Partial<Record<PortablePreferenceKey, unknown>> {
  const out: Partial<Record<PortablePreferenceKey, unknown>> = {};
  for (const key of PORTABLE_PREFERENCE_KEYS) {
    const entry = payload.entries[key];
    if (entry !== undefined && entry.value !== undefined) out[key] = entry.value;
  }
  return out;
}
