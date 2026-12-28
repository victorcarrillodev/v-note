import { stableJson } from "@vnote/shared";
import {
  type ConflictCopy,
  type JsonObject,
  type MergeInput,
  compareStrings,
  enc,
  isRecord,
  parseUpdatedAt,
} from "./syncMergeShared";

// Fusión pura a tres vías (y sin base) de bases de datos por filas, celdas, propiedades, vistas y vínculos (Spec 018 §8, T-111).

type DbRow = {
  pageId: string;
  position: string;
  createdAt: number;
  updatedAt: number;
  values: Record<string, unknown>;
};

type DbPropertyOrView = {
  id: string;
  position: string;
  [key: string]: unknown;
};

type DbLink = {
  propertyId: string;
  from: string;
  to: string;
};

const ABSENT = Symbol("ABSENT");

function propOf(obj: Record<string, unknown> | undefined, key: string): unknown {
  if (!obj || !Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === undefined) return ABSENT;
  return obj[key];
}

function canonicalOf(val: unknown): string {
  return val === ABSENT ? "__ABSENT__" : stableJson(val);
}

function cloneValue<T>(v: T): T {
  if (v === null || v === undefined || typeof v !== "object") return v;
  return JSON.parse(JSON.stringify(v)) as T;
}

/**
 * Orden total estrictamente conmutativo entre dos objetos con marca de tiempo:
 * mayor `updatedAt` gana; en empate, mayor JSON canónico (RF-111).
 */
function orderPair<T>(a: T, tsA: number, b: T, tsB: number): [primary: T, secondary: T] {
  if (tsA !== tsB) return tsA > tsB ? [a, b] : [b, a];
  return compareStrings(stableJson(a), stableJson(b)) >= 0 ? [a, b] : [b, a];
}

function pickThreeWay(
  bVal: unknown,
  pVal: unknown,
  sVal: unknown,
  hasBase: boolean,
): unknown {
  const pJson = canonicalOf(pVal);
  const sJson = canonicalOf(sVal);
  if (pJson === sJson) return pVal;
  if (!hasBase) return pVal;
  const bJson = canonicalOf(bVal);
  const pChanged = pJson !== bJson;
  const sChanged = sJson !== bJson;
  if (!pChanged && sChanged) return sVal;
  return pVal;
}

function mergeRecordFields<T extends Record<string, unknown>>(
  base: T | undefined,
  local: T,
  remote: T,
  localTs: number,
  remoteTs: number,
): T {
  if (stableJson(local) === stableJson(remote)) return cloneValue(local);
  const [primary, secondary] = orderPair(local, localTs, remote, remoteTs);
  const hasBase = base !== undefined;
  const keys = new Set<string>([
    ...Object.keys(base ?? {}),
    ...Object.keys(primary),
    ...Object.keys(secondary),
  ]);
  const out: Record<string, unknown> = {};
  for (const key of [...keys].sort(compareStrings)) {
    const chosen = pickThreeWay(propOf(base, key), propOf(primary, key), propOf(secondary, key), hasBase);
    if (chosen !== ABSENT) out[key] = cloneValue(chosen);
  }
  return out as T;
}

function mergeById<T extends DbPropertyOrView>(
  baseItems: readonly T[] | undefined,
  localItems: readonly T[],
  remoteItems: readonly T[],
  localTs: number,
  remoteTs: number,
): Map<string, T> {
  const toMap = (list: readonly T[]) => {
    const m = new Map<string, T>();
    for (const item of list) if (item && typeof item.id === "string" && !m.has(item.id)) m.set(item.id, item);
    return m;
  };
  const bMap = baseItems ? toMap(baseItems) : undefined;
  const lMap = toMap(localItems);
  const rMap = toMap(remoteItems);

  const merged = new Map<string, T>();
  for (const id of new Set<string>([...(bMap?.keys() ?? []), ...lMap.keys(), ...rMap.keys()])) {
    const b = bMap?.get(id);
    const l = lMap.get(id);
    const r = rMap.get(id);
    if (l && r) {
      merged.set(id, mergeRecordFields(b, l, r, localTs, remoteTs));
    } else if (l && !r) {
      // Sin base: conservar; con base: solo sobrevive si fue añadido o editado (RF-101)
      if (!bMap || !b || stableJson(l) !== stableJson(b)) merged.set(id, cloneValue(l));
    } else if (!l && r) {
      if (!bMap || !b || stableJson(r) !== stableJson(b)) merged.set(id, cloneValue(r));
    }
  }
  return merged;
}

function mergeRowValues(
  baseValues: Record<string, unknown> | undefined,
  primaryValues: Record<string, unknown>,
  secondaryValues: Record<string, unknown>,
  hasBase: boolean,
): Record<string, unknown> {
  const keys = new Set<string>([
    ...Object.keys(baseValues ?? {}),
    ...Object.keys(primaryValues),
    ...Object.keys(secondaryValues),
  ]);
  const out: Record<string, unknown> = {};

  for (const propId of [...keys].sort(compareStrings)) {
    const bVal = propOf(baseValues, propId);
    const pVal = propOf(primaryValues, propId);
    const sVal = propOf(secondaryValues, propId);
    const pJson = canonicalOf(pVal);
    const sJson = canonicalOf(sVal);

    if (pJson === sJson) {
      if (pVal !== ABSENT) out[propId] = cloneValue(pVal);
      continue;
    }

    if (!hasBase) {
      // Sin base: propiedades exclusivas de cada lado se combinan; si ambos tienen valor distinto, gana primary
      if (pVal !== ABSENT && sVal === ABSENT) out[propId] = cloneValue(pVal);
      else if (pVal === ABSENT && sVal !== ABSENT) out[propId] = cloneValue(sVal);
      else if (pVal !== ABSENT) out[propId] = cloneValue(pVal);
      continue;
    }

    const bJson = canonicalOf(bVal);
    const pChanged = pJson !== bJson;
    const sChanged = sJson !== bJson;

    if (pChanged && !sChanged) {
      if (pVal !== ABSENT) out[propId] = cloneValue(pVal);
    } else if (!pChanged && sChanged) {
      if (sVal !== ABSENT) out[propId] = cloneValue(sVal);
    } else {
      // Ambos cambiaron a distinto valor: borrar celda vs editar celda -> gana la edición (RF-101);
      // si ambos editaron a distinto valor, gana la fila más reciente (primary, desempate canónico)
      if (pVal === ABSENT && sVal !== ABSENT) out[propId] = cloneValue(sVal);
      else if (pVal !== ABSENT) out[propId] = cloneValue(pVal);
    }
  }

  return out;
}

function mergeRows(
  baseRows: readonly DbRow[] | undefined,
  localRows: readonly DbRow[],
  remoteRows: readonly DbRow[],
): DbRow[] {
  const toMap = (list: readonly DbRow[]) => {
    const m = new Map<string, DbRow>();
    for (const row of list) if (row && typeof row.pageId === "string" && !m.has(row.pageId)) m.set(row.pageId, row);
    return m;
  };
  const bMap = baseRows ? toMap(baseRows) : undefined;
  const lMap = toMap(localRows);
  const rMap = toMap(remoteRows);

  const merged: DbRow[] = [];

  for (const pageId of new Set<string>([...(bMap?.keys() ?? []), ...lMap.keys(), ...rMap.keys()])) {
    const bRow = bMap?.get(pageId);
    const lRow = lMap.get(pageId);
    const rRow = rMap.get(pageId);

    if (lRow && rRow) {
      if (stableJson(lRow) === stableJson(rRow)) {
        merged.push(cloneValue(lRow));
        continue;
      }
      const lTs = parseUpdatedAt(lRow.updatedAt);
      const rTs = parseUpdatedAt(rRow.updatedAt);
      const [primary, secondary] = orderPair(lRow, lTs, rRow, rTs);
      const hasBase = bRow !== undefined;

      const position = pickThreeWay(
        bRow?.position,
        primary.position,
        secondary.position,
        hasBase,
      );
      const values = mergeRowValues(
        isRecord(bRow?.values) ? bRow.values : undefined,
        isRecord(primary.values) ? primary.values : {},
        isRecord(secondary.values) ? secondary.values : {},
        hasBase,
      );

      merged.push({
        pageId,
        position: typeof position === "string" ? position : primary.position,
        createdAt: Math.min(parseUpdatedAt(lRow.createdAt), parseUpdatedAt(rRow.createdAt)),
        updatedAt: Math.max(lTs, rTs),
        values,
      });
    } else if (lRow && !rRow) {
      // Borrar fila vs editar fila -> gana la edición (RF-101)
      if (!bMap || !bRow || stableJson(lRow) !== stableJson(bRow)) {
        merged.push(cloneValue(lRow));
      }
    } else if (!lRow && rRow) {
      if (!bMap || !bRow || stableJson(rRow) !== stableJson(bRow)) {
        merged.push(cloneValue(rRow));
      }
    }
  }

  return merged.sort(
    (a, b) => compareStrings(String(a.position ?? ""), String(b.position ?? "")) || compareStrings(a.pageId, b.pageId),
  );
}

function mergeDbLinks(
  baseLinks: readonly DbLink[] | undefined,
  localLinks: readonly DbLink[],
  remoteLinks: readonly DbLink[],
): DbLink[] {
  const keyOf = (l: DbLink) => `${l.propertyId}:${l.from}:${l.to}`;
  const bSet = baseLinks ? new Set(baseLinks.map(keyOf)) : undefined;
  const lMap = new Map<string, DbLink>();
  for (const l of localLinks) lMap.set(keyOf(l), l);
  const rMap = new Map<string, DbLink>();
  for (const l of remoteLinks) rMap.set(keyOf(l), l);

  const out = new Map<string, DbLink>();
  for (const key of new Set<string>([...lMap.keys(), ...rMap.keys()])) {
    const l = lMap.get(key);
    const r = rMap.get(key);
    if (l && r) {
      out.set(key, l);
    } else if (l) {
      if (!bSet || !bSet.has(key)) out.set(key, l);
    } else if (r) {
      if (!bSet || !bSet.has(key)) out.set(key, r);
    }
  }
  return [...out.entries()]
    .sort(([ka], [kb]) => compareStrings(ka, kb))
    .map(([, v]) => v);
}

/**
 * Fusión pura a tres vías (y sin base) de dos objetos de base de datos (`databases/<id>.json`).
 * 100 % determinista y conmutativa (RF-100, RF-101, RF-102, RF-111).
 */
export function mergeDatabaseJsonObjects(params: {
  baseDb?: JsonObject;
  localDb: JsonObject;
  remoteDb: JsonObject;
}): JsonObject {
  const { baseDb, localDb, remoteDb } = params;
  const localUpdatedAt = parseUpdatedAt(localDb.updatedAt);
  const remoteUpdatedAt = parseUpdatedAt(remoteDb.updatedAt);
  const [primaryDb, secondaryDb] = orderPair(localDb, localUpdatedAt, remoteDb, remoteUpdatedAt);
  const hasBase = baseDb !== undefined;

  const baseProps = baseDb && Array.isArray(baseDb.properties) ? (baseDb.properties as DbPropertyOrView[]) : undefined;
  const localProps = Array.isArray(localDb.properties) ? (localDb.properties as DbPropertyOrView[]) : [];
  const remoteProps = Array.isArray(remoteDb.properties) ? (remoteDb.properties as DbPropertyOrView[]) : [];

  const baseViews = baseDb && Array.isArray(baseDb.views) ? (baseDb.views as DbPropertyOrView[]) : undefined;
  const localViews = Array.isArray(localDb.views) ? (localDb.views as DbPropertyOrView[]) : [];
  const remoteViews = Array.isArray(remoteDb.views) ? (remoteDb.views as DbPropertyOrView[]) : [];

  const baseRows = baseDb && Array.isArray(baseDb.rows) ? (baseDb.rows as DbRow[]) : undefined;
  const localRows = Array.isArray(localDb.rows) ? (localDb.rows as DbRow[]) : [];
  const remoteRows = Array.isArray(remoteDb.rows) ? (remoteDb.rows as DbRow[]) : [];

  const baseLinks = baseDb && Array.isArray(baseDb.links) ? (baseDb.links as DbLink[]) : undefined;
  const localLinks = Array.isArray(localDb.links) ? (localDb.links as DbLink[]) : [];
  const remoteLinks = Array.isArray(remoteDb.links) ? (remoteDb.links as DbLink[]) : [];

  const propsMap = mergeById(baseProps, localProps, remoteProps, localUpdatedAt, remoteUpdatedAt);
  const viewsMap = mergeById(baseViews, localViews, remoteViews, localUpdatedAt, remoteUpdatedAt);
  const mergedRows = mergeRows(baseRows, localRows, remoteRows);
  let mergedLinks = mergeDbLinks(baseLinks, localLinks, remoteLinks);

  // Integridad referencial: si una celda o vínculo vivo usa una propiedad borrada en el otro lado, resucita esa propiedad
  const localPropById = new Map(localProps.map((p) => [p.id, p]));
  const remotePropById = new Map(remoteProps.map((p) => [p.id, p]));
  const ensureProperty = (propId: string): boolean => {
    if (propsMap.has(propId)) return true;
    const candidate = localPropById.get(propId) ?? remotePropById.get(propId);
    if (!candidate) return false;
    propsMap.set(propId, cloneValue(candidate));
    return true;
  };

  for (const row of mergedRows) {
    for (const propId of Object.keys(row.values)) {
      if (!ensureProperty(propId)) {
        delete row.values[propId];
      }
    }
  }
  mergedLinks = mergedLinks.filter((l) => ensureProperty(l.propertyId));

  const sortedProps = [...propsMap.values()].sort(
    (a, b) => compareStrings(String(a.position ?? ""), String(b.position ?? "")) || compareStrings(a.id, b.id),
  );
  const sortedViews = [...viewsMap.values()].sort(
    (a, b) => compareStrings(String(a.position ?? ""), String(b.position ?? "")) || compareStrings(a.id, b.id),
  );

  const pickMeta = (key: string, fallback: unknown) => {
    const v = pickThreeWay(propOf(baseDb, key), propOf(primaryDb, key), propOf(secondaryDb, key), hasBase);
    return v === ABSENT ? fallback : cloneValue(v);
  };

  return {
    id: primaryDb.id ?? secondaryDb.id,
    name: pickMeta("name", primaryDb.name ?? secondaryDb.name),
    pageId: pickMeta("pageId", null),
    hostPageId: pickMeta("hostPageId", null),
    createdAt: Math.min(parseUpdatedAt(localDb.createdAt), parseUpdatedAt(remoteDb.createdAt)),
    updatedAt: Math.max(localUpdatedAt, remoteUpdatedAt),
    properties: sortedProps,
    views: sortedViews,
    rows: mergedRows,
    links: mergedLinks,
  };
}

export async function mergeDatabaseObjects(params: {
  workspaceId: string;
  baseDb?: JsonObject;
  localDb: JsonObject;
  remoteDb: JsonObject;
  input: MergeInput;
  conflicts?: ConflictCopy[];
}): Promise<Uint8Array> {
  const merged = mergeDatabaseJsonObjects({
    baseDb: params.baseDb,
    localDb: params.localDb,
    remoteDb: params.remoteDb,
  });
  return enc.encode(stableJson(merged));
}
