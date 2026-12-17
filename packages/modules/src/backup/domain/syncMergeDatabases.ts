import { stableJson } from "@vnote/shared";
import {
  sha256Hex,
} from "./destination";
import { type ConflictCopy, type JsonObject, type MergeInput, compareStrings, enc, formatConflictDate, parseUpdatedAt, remoteDeviceLabel, shouldRemoteWin } from "./syncMergeShared";

// Fusión de bases de datos por filas, propiedades, vistas y vínculos (spec 013, T-008: movido sin cambios desde syncMerge.ts).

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

function mergeById<T extends DbPropertyOrView>(
  localItems: readonly T[],
  remoteItems: readonly T[],
  remoteWins: boolean,
): T[] {
  const map = new Map<string, T>();
  for (const item of localItems) map.set(item.id, item);
  for (const item of remoteItems) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if (stableJson(existing) !== stableJson(item) && remoteWins) {
      map.set(item.id, item);
    }
  }
  return [...map.values()].sort(
    (a, b) => compareStrings(String(a.position ?? ""), String(b.position ?? "")) || compareStrings(a.id, b.id),
  );
}

function mergeDbLinks(localLinks: readonly DbLink[], remoteLinks: readonly DbLink[]): DbLink[] {
  const map = new Map<string, DbLink>();
  for (const link of [...localLinks, ...remoteLinks]) {
    const key = `${link.propertyId}:${link.from}:${link.to}`;
    if (!map.has(key)) map.set(key, link);
  }
  return [...map.entries()]
    .sort(([ka], [kb]) => compareStrings(ka, kb))
    .map(([, v]) => v);
}

export async function mergeDatabaseObjects(params: {
  workspaceId: string;
  localDb: JsonObject;
  remoteDb: JsonObject;
  input: MergeInput;
  conflicts: ConflictCopy[];
}): Promise<Uint8Array> {
  const { workspaceId, localDb, remoteDb, input, conflicts } = params;
  const localUpdatedAt = parseUpdatedAt(localDb.updatedAt);
  const remoteUpdatedAt = parseUpdatedAt(remoteDb.updatedAt);
  const remoteWins = shouldRemoteWin(
    localUpdatedAt,
    remoteUpdatedAt,
    input.device.deviceId,
    input.remoteManifest.deviceId ?? "",
  );
  const metaWinner = remoteWins ? remoteDb : localDb;

  const localProps = Array.isArray(localDb.properties) ? (localDb.properties as DbPropertyOrView[]) : [];
  const remoteProps = Array.isArray(remoteDb.properties) ? (remoteDb.properties as DbPropertyOrView[]) : [];
  const localViews = Array.isArray(localDb.views) ? (localDb.views as DbPropertyOrView[]) : [];
  const remoteViews = Array.isArray(remoteDb.views) ? (remoteDb.views as DbPropertyOrView[]) : [];
  const localRows = Array.isArray(localDb.rows) ? (localDb.rows as DbRow[]) : [];
  const remoteRows = Array.isArray(remoteDb.rows) ? (remoteDb.rows as DbRow[]) : [];
  const localLinks = Array.isArray(localDb.links) ? (localDb.links as DbLink[]) : [];
  const remoteLinks = Array.isArray(remoteDb.links) ? (remoteDb.links as DbLink[]) : [];

  const rowMap = new Map<string, DbRow>();
  for (const row of localRows) rowMap.set(row.pageId, row);

  for (const rRow of remoteRows) {
    const lRow = rowMap.get(rRow.pageId);
    if (!lRow) {
      rowMap.set(rRow.pageId, rRow);
      continue;
    }
    if (stableJson(lRow) === stableJson(rRow)) continue;

    const rowRemoteWins = shouldRemoteWin(
      parseUpdatedAt(lRow.updatedAt),
      parseUpdatedAt(rRow.updatedAt),
      input.device.deviceId,
      input.remoteManifest.deviceId ?? "",
    );
    rowMap.set(rRow.pageId, rowRemoteWins ? rRow : lRow);

    if (!conflicts.some((c) => c.workspaceId === workspaceId && c.originalPageId === rRow.pageId)) {
      const loserRow = rowRemoteWins ? lRow : rRow;
      const sourceDeviceName = rowRemoteWins ? input.device.deviceName : remoteDeviceLabel(input.remoteManifest);
      const loserBytes = enc.encode(stableJson(loserRow));
      const shortHash = (await sha256Hex(loserBytes)).slice(0, 8);
      const conflictPageId = `${rRow.pageId}-conflict-${shortHash}`;
      const title = `${rRow.pageId} (conflicto - ${sourceDeviceName}, ${formatConflictDate(input.nowMs)})`;
      conflicts.push({
        workspaceId,
        originalPageId: rRow.pageId,
        conflictPageId,
        conflictPath: `workspaces/${workspaceId}/data/${conflictPageId}.json`,
        title,
        sourceDeviceName,
        conflictAt: input.nowMs,
        bytes: loserBytes,
      });
    }
  }

  const mergedRows = [...rowMap.values()].sort(
    (a, b) => compareStrings(String(a.position ?? ""), String(b.position ?? "")) || compareStrings(a.pageId, b.pageId),
  );

  const merged: JsonObject = {
    id: metaWinner.id ?? localDb.id,
    name: metaWinner.name ?? localDb.name,
    pageId: metaWinner.pageId ?? null,
    hostPageId: metaWinner.hostPageId ?? null,
    createdAt: Math.min(parseUpdatedAt(localDb.createdAt), parseUpdatedAt(remoteDb.createdAt)),
    updatedAt: Math.max(localUpdatedAt, remoteUpdatedAt),
    properties: mergeById(localProps, remoteProps, remoteWins),
    views: mergeById(localViews, remoteViews, remoteWins),
    rows: mergedRows,
    links: mergeDbLinks(localLinks, remoteLinks),
  };

  return enc.encode(stableJson(merged));
}
