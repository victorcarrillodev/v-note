import { stableJson } from "@vnote/shared";
import type { AssetNoteRow } from "./assetNotes";
import type { RemindersFile } from "./databases";
import type { StickiesBackup, StickyBoardBackup, StickyGroupBackup, StickyNoteBackup } from "./stickies";
import type { TagsFile } from "./tags";
import { compareStrings, enc, isRecord, type JsonObject, parseUpdatedAt, tryParseJsonObject } from "./syncMergeShared";

const ABSENT = Symbol("ABSENT");

type StickyLinkBackup = { noteId: string; pageId: string; [key: string]: unknown };
type StickiesWithOptionalLinks = StickiesBackup & { links?: StickyLinkBackup[] };

function parseOptionalJson(bytes: Uint8Array | null | undefined): JsonObject | undefined {
  if (!bytes || bytes.byteLength === 0) return undefined;
  const parsed = tryParseJsonObject(bytes);
  return parsed.ok ? parsed.value : undefined;
}

function propOf(obj: JsonObject | undefined, key: string): unknown {
  if (!obj || !Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === undefined) return ABSENT;
  return obj[key];
}

function canonicalOf(val: unknown): string {
  return val === ABSENT ? "__ABSENT__" : stableJson(val);
}

function itemTimestamp(item: JsonObject, fallback: number): number {
  if (typeof item.updated_at === "number" && Number.isFinite(item.updated_at)) return item.updated_at;
  if (typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt)) return item.updatedAt;
  return fallback;
}

/**
 * Orden total conmutativo entre dos versiones de un mismo elemento: mayor timestamp gana;
 * en empate, mayor JSON canónico (nunca «local gana», RF-111).
 */
function orderPair<T extends JsonObject>(
  a: T,
  aFallbackTs: number,
  b: T,
  bFallbackTs: number,
): [primary: T, secondary: T] {
  const tsA = itemTimestamp(a, aFallbackTs);
  const tsB = itemTimestamp(b, bFallbackTs);
  if (tsA !== tsB) return tsA > tsB ? [a, b] : [b, a];
  return compareStrings(stableJson(a), stableJson(b)) >= 0 ? [a, b] : [b, a];
}

function mergeRecordItem<T extends JsonObject>(
  base: T | undefined,
  local: T,
  remote: T,
  localUpdatedAt: number,
  remoteUpdatedAt: number,
): T {
  if (stableJson(local) === stableJson(remote)) return { ...local };
  const [primary, secondary] = orderPair(local, localUpdatedAt, remote, remoteUpdatedAt);
  const hasBase = base !== undefined;
  const keys = new Set<string>([
    ...Object.keys(base ?? {}),
    ...Object.keys(primary),
    ...Object.keys(secondary),
  ]);

  const out: JsonObject = {};
  for (const key of [...keys].sort(compareStrings)) {
    const pVal = propOf(primary, key);
    const sVal = propOf(secondary, key);
    if ((key === "updated_at" || key === "updatedAt") && typeof pVal === "number" && typeof sVal === "number") {
      out[key] = Math.max(pVal, sVal);
      continue;
    }
    if ((key === "created_at" || key === "createdAt") && typeof pVal === "number" && typeof sVal === "number") {
      out[key] = Math.min(pVal, sVal);
      continue;
    }

    const pJson = canonicalOf(pVal);
    const sJson = canonicalOf(sVal);
    let chosen: unknown;
    if (pJson === sJson) {
      chosen = pVal;
    } else if (!hasBase) {
      chosen = pVal;
    } else {
      const bJson = canonicalOf(propOf(base, key));
      const pChanged = pJson !== bJson;
      const sChanged = sJson !== bJson;
      chosen = !pChanged && sChanged ? sVal : pVal;
    }

    if (chosen !== ABSENT) {
      out[key] = typeof chosen === "object" && chosen !== null ? JSON.parse(JSON.stringify(chosen)) : chosen;
    }
  }
  return out as T;
}

function indexByKey<T extends JsonObject>(items: readonly T[], keyOf: (item: T) => string): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    if (!isRecord(item)) continue;
    const k = keyOf(item);
    if (k && !map.has(k)) map.set(k, item);
  }
  return map;
}

/**
 * Fusión genérica a 3 vías (y sin base) por clave estable:
 * - Solo añadido en un lado -> se conserva.
 * - Borrado en un lado y sin cambios en el otro -> se borra.
 * - Borrado en un lado y editado en el otro -> gana la edición (RF-101).
 * - Editado en ambos lados -> fusión campo a campo, 100 % conmutativa (RF-111).
 */
function mergeRecordCollection<T extends JsonObject>(params: {
  base?: readonly T[];
  local: readonly T[];
  remote: readonly T[];
  keyOf: (item: T) => string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
}): Map<string, T> {
  const { base, local, remote, keyOf, localUpdatedAt, remoteUpdatedAt } = params;
  const baseMap = base ? indexByKey(base, keyOf) : undefined;
  const localMap = indexByKey(local, keyOf);
  const remoteMap = indexByKey(remote, keyOf);

  const allKeys = new Set<string>([
    ...(baseMap?.keys() ?? []),
    ...localMap.keys(),
    ...remoteMap.keys(),
  ]);

  const merged = new Map<string, T>();

  for (const key of allKeys) {
    const b = baseMap?.get(key);
    const l = localMap.get(key);
    const r = remoteMap.get(key);

    if (l && r) {
      merged.set(key, mergeRecordItem(b, l, r, localUpdatedAt, remoteUpdatedAt));
    } else if (l && !r) {
      if (!baseMap || !b || stableJson(l) !== stableJson(b)) {
        merged.set(key, { ...l });
      }
    } else if (!l && r) {
      if (!baseMap || !b || stableJson(r) !== stableJson(b)) {
        merged.set(key, { ...r });
      }
    }
  }

  return merged;
}

function mergeKeySet<T>(params: {
  base?: readonly T[];
  local: readonly T[];
  remote: readonly T[];
  keyOf: (item: T) => string;
}): Map<string, T> {
  const { base, local, remote, keyOf } = params;
  const toMap = (list: readonly T[]) => {
    const m = new Map<string, T>();
    for (const item of list) {
      const k = keyOf(item);
      if (k && !m.has(k)) m.set(k, item);
    }
    return m;
  };
  const bMap = base ? toMap(base) : undefined;
  const lMap = toMap(local);
  const rMap = toMap(remote);

  const out = new Map<string, T>();
  for (const key of new Set<string>([...lMap.keys(), ...rMap.keys()])) {
    const l = lMap.get(key);
    const r = rMap.get(key);
    if (l && r) {
      out.set(key, compareStrings(stableJson(l), stableJson(r)) >= 0 ? l : r);
    } else if (l) {
      if (!bMap || !bMap.has(key)) out.set(key, l);
    } else if (r) {
      if (!bMap || !bMap.has(key)) out.set(key, r);
    }
  }
  return out;
}

function asArray<T>(obj: JsonObject | undefined, key: string): T[] {
  const v = obj?.[key];
  return Array.isArray(v) ? (v as T[]) : [];
}

/**
 * Fusión pura a tres vías (y sin base) de `stickies.json`:
 * `boards` por `id`, `groups` por `id`, `notes` por `id` (con `updated_at` por nota y edición gana a borrado)
 * y `links` (si existen) por `(noteId, pageId)`. 100 % conmutativa (RF-102, RF-111).
 */
export function mergeStickiesJson(
  baseBytes: Uint8Array | null | undefined,
  localBytes: Uint8Array,
  remoteBytes: Uint8Array,
  localUpdatedAt: number,
  remoteUpdatedAt: number,
): Uint8Array {
  const baseObj = parseOptionalJson(baseBytes);
  const localObj = parseOptionalJson(localBytes) ?? {};
  const remoteObj = parseOptionalJson(remoteBytes) ?? {};

  const localBoards = asArray<StickyBoardBackup>(localObj, "boards");
  const remoteBoards = asArray<StickyBoardBackup>(remoteObj, "boards");
  const baseBoards = baseObj ? asArray<StickyBoardBackup>(baseObj, "boards") : undefined;

  const boardsMap = mergeRecordCollection<StickyBoardBackup>({
    base: baseBoards,
    local: localBoards,
    remote: remoteBoards,
    keyOf: (b) => b.id,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  const groupsMap = mergeRecordCollection<StickyGroupBackup>({
    base: baseObj ? asArray<StickyGroupBackup>(baseObj, "groups") : undefined,
    local: asArray<StickyGroupBackup>(localObj, "groups"),
    remote: asArray<StickyGroupBackup>(remoteObj, "groups"),
    keyOf: (g) => g.id,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  const notesMap = mergeRecordCollection<StickyNoteBackup>({
    base: baseObj ? asArray<StickyNoteBackup>(baseObj, "notes") : undefined,
    local: asArray<StickyNoteBackup>(localObj, "notes"),
    remote: asArray<StickyNoteBackup>(remoteObj, "notes"),
    keyOf: (n) => n.id,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  // Integridad referencial: si un grupo o nota viva apunta a un tablero borrado en el otro lado, resucita el tablero
  const localBoardById = indexByKey(localBoards, (b) => b.id);
  const remoteBoardById = indexByKey(remoteBoards, (b) => b.id);
  const ensureBoard = (boardId: string) => {
    if (boardsMap.has(boardId)) return;
    const candidate = localBoardById.get(boardId) ?? remoteBoardById.get(boardId);
    if (candidate) boardsMap.set(boardId, { ...candidate });
  };
  for (const g of groupsMap.values()) ensureBoard(g.board_id);
  for (const n of notesMap.values()) {
    ensureBoard(n.board_id);
    // Si su grupo se borró, liberar la nota al lienzo (RF-79)
    if (n.group_id !== null && !groupsMap.has(n.group_id)) {
      n.group_id = null;
    }
  }

  const boards = [...boardsMap.values()].sort(
    (a, b) => (a.sort_order - b.sort_order) || compareStrings(a.id, b.id),
  );
  const groups = [...groupsMap.values()].sort(
    (a, b) => compareStrings(a.board_id, b.board_id) || compareStrings(a.id, b.id),
  );
  const notes = [...notesMap.values()].sort(
    (a, b) => compareStrings(a.board_id, b.board_id) || compareStrings(a.id, b.id),
  );

  const result: StickiesWithOptionalLinks = { boards, groups, notes };

  const hasLinks =
    Array.isArray(baseObj?.links) || Array.isArray(localObj.links) || Array.isArray(remoteObj.links);
  if (hasLinks) {
    const mergedLinks = mergeKeySet<StickyLinkBackup>({
      base: baseObj ? asArray<StickyLinkBackup>(baseObj, "links") : undefined,
      local: asArray<StickyLinkBackup>(localObj, "links"),
      remote: asArray<StickyLinkBackup>(remoteObj, "links"),
      keyOf: (l) => `${l.noteId}:${l.pageId}`,
    });
    result.links = [...mergedLinks.values()]
      .filter((l) => notesMap.has(l.noteId))
      .sort((a, b) => compareStrings(a.noteId, b.noteId) || compareStrings(a.pageId, b.pageId));
  }

  return enc.encode(stableJson(result));
}

type TagItem = TagsFile["tags"][number];
type TagAssignment = TagsFile["assignments"][number];

/**
 * Fusión pura a tres vías (y sin base) de `tags.json`:
 * `tags` por `id` (deduplicando nombres repetidos de forma determinista) y `assignments` (`page_tags`)
 * por par `pageId:tagId`. 100 % conmutativa (RF-102, RF-111).
 */
export function mergeTagsJson(
  baseBytes: Uint8Array | null | undefined,
  localBytes: Uint8Array,
  remoteBytes: Uint8Array,
  localUpdatedAt = 0,
  remoteUpdatedAt = 0,
): Uint8Array {
  const baseObj = parseOptionalJson(baseBytes);
  const localObj = parseOptionalJson(localBytes) ?? {};
  const remoteObj = parseOptionalJson(remoteBytes) ?? {};

  const localTags = asArray<TagItem>(localObj, "tags");
  const remoteTags = asArray<TagItem>(remoteObj, "tags");

  const tagsMap = mergeRecordCollection<TagItem>({
    base: baseObj ? asArray<TagItem>(baseObj, "tags") : undefined,
    local: localTags,
    remote: remoteTags,
    keyOf: (t) => t.id,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  const assignmentsMap = mergeKeySet<TagAssignment>({
    base: baseObj ? asArray<TagAssignment>(baseObj, "assignments") : undefined,
    local: asArray<TagAssignment>(localObj, "assignments"),
    remote: asArray<TagAssignment>(remoteObj, "assignments"),
    keyOf: (a) => `${a.pageId}:${a.tagId}`,
  });

  // Si una asignación nueva/viva apunta a una etiqueta que el otro lado borró, resucitar la etiqueta
  const localTagById = indexByKey(localTags, (t) => t.id);
  const remoteTagById = indexByKey(remoteTags, (t) => t.id);
  for (const a of assignmentsMap.values()) {
    if (!tagsMap.has(a.tagId)) {
      const candidate = localTagById.get(a.tagId) ?? remoteTagById.get(a.tagId);
      if (candidate) tagsMap.set(a.tagId, { ...candidate });
    }
  }

  // Deduplicar etiquetas que comparten nombre (case-insensitive) tras creación simultánea en dos equipos
  const byLowerName = new Map<string, TagItem[]>();
  for (const t of tagsMap.values()) {
    const key = t.name.toLowerCase();
    const list = byLowerName.get(key) ?? [];
    list.push(t);
    byLowerName.set(key, list);
  }

  const idRemap = new Map<string, string>();
  const dedupTags: TagItem[] = [];
  for (const group of byLowerName.values()) {
    group.sort(
      (a, b) => (parseUpdatedAt(a.createdAt) - parseUpdatedAt(b.createdAt)) || compareStrings(a.id, b.id),
    );
    const winner = group[0]!;
    dedupTags.push(winner);
    for (let i = 1; i < group.length; i++) {
      idRemap.set(group[i]!.id, winner.id);
    }
  }

  const survivingTagIds = new Set(dedupTags.map((t) => t.id));
  const remappedAssignments = new Map<string, TagAssignment>();
  for (const a of assignmentsMap.values()) {
    const tagId = idRemap.get(a.tagId) ?? a.tagId;
    if (!survivingTagIds.has(tagId)) continue;
    const key = `${a.pageId}:${tagId}`;
    if (!remappedAssignments.has(key)) {
      remappedAssignments.set(key, { pageId: a.pageId, tagId });
    }
  }

  const tags = dedupTags.sort(
    (a, b) => compareStrings(a.name.toLowerCase(), b.name.toLowerCase()) || compareStrings(a.id, b.id),
  );
  const assignments = [...remappedAssignments.values()].sort(
    (a, b) => compareStrings(a.pageId, b.pageId) || compareStrings(a.tagId, b.tagId),
  );

  const result: TagsFile = { tags, assignments };
  return enc.encode(stableJson(result));
}

type ReminderTask = RemindersFile["tasks"][number];
type ReminderState = RemindersFile["states"][number];

/**
 * Fusión pura a tres vías (y sin base) de `reminders.json`:
 * `tasks` por `id` y `states` por `taskId` (edición gana a borrado, desempate determinista).
 * 100 % conmutativa (RF-102, RF-111).
 */
export function mergeRemindersJson(
  baseBytes: Uint8Array | null | undefined,
  localBytes: Uint8Array,
  remoteBytes: Uint8Array,
  localUpdatedAt = 0,
  remoteUpdatedAt = 0,
): Uint8Array {
  const baseObj = parseOptionalJson(baseBytes);
  const localObj = parseOptionalJson(localBytes) ?? {};
  const remoteObj = parseOptionalJson(remoteBytes) ?? {};

  const tasksMap = mergeRecordCollection<ReminderTask>({
    base: baseObj ? asArray<ReminderTask>(baseObj, "tasks") : undefined,
    local: asArray<ReminderTask>(localObj, "tasks"),
    remote: asArray<ReminderTask>(remoteObj, "tasks"),
    keyOf: (t) => t.id,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  const statesMap = mergeRecordCollection<ReminderState>({
    base: baseObj ? asArray<ReminderState>(baseObj, "states") : undefined,
    local: asArray<ReminderState>(localObj, "states"),
    remote: asArray<ReminderState>(remoteObj, "states"),
    keyOf: (s) => s.taskId,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  const result: RemindersFile = {
    tasks: [...tasksMap.values()].sort((a, b) => compareStrings(a.id, b.id)),
    states: [...statesMap.values()].sort(
      (a, b) => compareStrings(a.taskId, b.taskId) || compareStrings(a.occurrence, b.occurrence),
    ),
  };

  return enc.encode(stableJson(result));
}

/**
 * Fusión pura a tres vías (y sin base) de `asset-notes.json`:
 * `notes` por `id` (edición gana a borrado, desempate por `updatedAt` + canónico).
 * 100 % conmutativa (RF-102, RF-111).
 */
export function mergeAssetNotesJson(
  baseBytes: Uint8Array | null | undefined,
  localBytes: Uint8Array,
  remoteBytes: Uint8Array,
  localUpdatedAt = 0,
  remoteUpdatedAt = 0,
): Uint8Array {
  const baseObj = parseOptionalJson(baseBytes);
  const localObj = parseOptionalJson(localBytes) ?? {};
  const remoteObj = parseOptionalJson(remoteBytes) ?? {};

  const notesMap = mergeRecordCollection<AssetNoteRow>({
    base: baseObj ? asArray<AssetNoteRow>(baseObj, "notes") : undefined,
    local: asArray<AssetNoteRow>(localObj, "notes"),
    remote: asArray<AssetNoteRow>(remoteObj, "notes"),
    keyOf: (n) => n.id,
    localUpdatedAt,
    remoteUpdatedAt,
  });

  const notes = [...notesMap.values()].sort(
    (a, b) => compareStrings(a.hash, b.hash) || (a.page - b.page) || compareStrings(a.id, b.id),
  );

  return enc.encode(stableJson({ notes }));
}
