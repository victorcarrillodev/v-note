import { MAX_SAVED_ACCENTS, parseCustomAccent, type CustomAccent } from "./accents";

export interface SavedAccent {
  value: CustomAccent;
  name?: string;
}

export const SAVED_ACCENTS_KEY = "vnote.page.savedAccents";
export const SAVED_ACCENTS_EVENT = "vnote:savedAccents";
const MAX_ACCENT_NAME_LENGTH = 40;

function defaultStorage(): Storage | undefined {
  return typeof localStorage !== "undefined" ? localStorage : undefined;
}

function normalizeName(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  const trimmed = name.trim().slice(0, MAX_ACCENT_NAME_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}

function notifySavedAccents(): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent(SAVED_ACCENTS_EVENT));
  }
}

/** Valida, deduplica y normaliza una lista de acentos guardados (acepta formato legado de strings). */
export function parseSavedAccents(raw: unknown): SavedAccent[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const out: SavedAccent[] = [];
  const seen = new Set<CustomAccent>();
  for (const item of list) {
    const rawVal = typeof item === "string" ? item : item && typeof item === "object" ? (item as { value?: unknown }).value : undefined;
    const value = parseCustomAccent(rawVal);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    const name = item && typeof item === "object" ? normalizeName((item as { name?: unknown }).name) : undefined;
    out.push(name ? { value, name } : { value });
    if (out.length >= MAX_SAVED_ACCENTS) break;
  }
  return out;
}

export function loadSavedAccents(storage: Storage | undefined = defaultStorage()): SavedAccent[] {
  try {
    const raw = storage?.getItem(SAVED_ACCENTS_KEY);
    if (!raw) return [];
    return parseSavedAccents(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveSavedAccents(list: SavedAccent[], storage: Storage | undefined = defaultStorage()): void {
  const normalized = parseSavedAccents(list);
  try {
    storage?.setItem(SAVED_ACCENTS_KEY, JSON.stringify(normalized));
  } catch {
    /* sin almacenamiento: la lista vive solo mientras dura la sesión */
  }
  notifySavedAccents();
}

export function addSavedAccent(
  value: CustomAccent,
  name?: string,
  storage: Storage | undefined = defaultStorage(),
): SavedAccent[] {
  const parsed = parseCustomAccent(value);
  if (!parsed) return loadSavedAccents(storage);
  const cur = loadSavedAccents(storage);
  const normName = normalizeName(name);
  const existingIdx = cur.findIndex((c) => c.value === parsed);
  let next: SavedAccent[];
  if (existingIdx >= 0) {
    next = cur.map((c, i) => (i === existingIdx ? (normName ? { value: parsed, name: normName } : { value: parsed }) : c));
  } else {
    const entry: SavedAccent = normName ? { value: parsed, name: normName } : { value: parsed };
    next = [...cur, entry].slice(-MAX_SAVED_ACCENTS);
  }
  saveSavedAccents(next, storage);
  return next;
}

export function renameSavedAccent(
  value: CustomAccent,
  name: string,
  storage: Storage | undefined = defaultStorage(),
): SavedAccent[] {
  const parsed = parseCustomAccent(value);
  if (!parsed) return loadSavedAccents(storage);
  const normName = normalizeName(name);
  const next = loadSavedAccents(storage).map((c) =>
    c.value === parsed ? (normName ? { value: parsed, name: normName } : { value: parsed }) : c,
  );
  saveSavedAccents(next, storage);
  return next;
}

export function updateSavedAccent(
  oldValue: CustomAccent,
  newValue: CustomAccent,
  name?: string,
  storage: Storage | undefined = defaultStorage(),
): SavedAccent[] {
  const oldParsed = parseCustomAccent(oldValue);
  const newParsed = parseCustomAccent(newValue);
  if (!oldParsed || !newParsed) return loadSavedAccents(storage);

  const cur = loadSavedAccents(storage);
  const normName = name !== undefined ? normalizeName(name) : cur.find((c) => c.value === oldParsed)?.name;
  const filtered = cur.filter((c) => c.value !== oldParsed && c.value !== newParsed);
  const entry: SavedAccent = normName ? { value: newParsed, name: normName } : { value: newParsed };
  const idx = cur.findIndex((c) => c.value === oldParsed);
  const insertAt = idx >= 0 ? Math.min(idx, filtered.length) : filtered.length;
  const next = [...filtered.slice(0, insertAt), entry, ...filtered.slice(insertAt)].slice(0, MAX_SAVED_ACCENTS);
  saveSavedAccents(next, storage);
  return next;
}

export function removeSavedAccent(
  value: CustomAccent,
  storage: Storage | undefined = defaultStorage(),
): SavedAccent[] {
  const parsed = parseCustomAccent(value) ?? value;
  const next = loadSavedAccents(storage).filter((c) => c.value !== parsed);
  saveSavedAccents(next, storage);
  return next;
}
