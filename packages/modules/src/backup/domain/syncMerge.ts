import { parseWordList, serializeWordList } from "@vnote/modules/spellcheck";
import { ok, stableJson } from "@vnote/shared";
import {
  sha256Hex,
  validateRemoteManifest,
  type DestResult,
  type RemoteManifest,
  type Tombstone,
} from "./destination";
import { mergePortablePreferences, parsePortablePreferences } from "./portablePrefs";
import { evaluateTombstone, mergeTombstones } from "./tombstones";

export const SUPPORTED_SYNC_FORMAT_VERSION = 2;

export type SyncDeviceInfo = {
  deviceId: string;
  deviceName: string;
};

export type ConflictCopy = {
  workspaceId: string;
  originalPageId: string;
  conflictPageId: string;
  conflictPath: string;
  title: string;
  sourceDeviceName: string;
  conflictAt: number;
  bytes: Uint8Array;
};

export type SyncWarning = {
  path: string;
  kind: "CORRUPT_REMOTE_FILE";
  message: string;
};

export type MergeInput = {
  base: RemoteManifest | null;
  localFiles: Map<string, Uint8Array>;
  localTombstones: readonly Tombstone[];
  remoteManifest: RemoteManifest;
  remoteFiles: Map<string, Uint8Array>;
  device: SyncDeviceInfo;
  nowMs: number;
  supportedFormatVersion?: number;
};

export type MergePlan = {
  toApplyLocally: Map<string, Uint8Array>;
  toDeleteLocally: string[];
  toUpload: Map<string, Uint8Array>;
  toRemoveRemotely: string[];
  mergedTombstones: Tombstone[];
  conflicts: ConflictCopy[];
  warnings: SyncWarning[];
};

const enc = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const PAGE_PATH_RE = /^workspaces\/([^/]+)\/data\/([^/]+)\.json$/;
const DB_PATH_RE = /^workspaces\/([^/]+)\/databases\/([^/]+)\.json$/;
const WS_PREFIX_RE = /^workspaces\/([^/]+)\/(.+)$/;

type JsonObject = Record<string, unknown>;

function isRecord(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function tryParseJsonObject(bytes: Uint8Array): { ok: true; value: JsonObject } | { ok: false; message: string } {
  try {
    const parsed: unknown = JSON.parse(utf8Decoder.decode(bytes));
    if (!isRecord(parsed)) {
      return { ok: false, message: "El archivo JSON no contiene un objeto raíz válido" };
    }
    return { ok: true, value: parsed };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "JSON remoto inválido",
    };
  }
}

function parseUpdatedAt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatConflictDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

function shouldRemoteWin(
  localUpdatedAt: number,
  remoteUpdatedAt: number,
  localDeviceId: string,
  remoteDeviceId: string,
): boolean {
  if (remoteUpdatedAt !== localUpdatedAt) return remoteUpdatedAt > localUpdatedAt;
  return compareStrings(remoteDeviceId, localDeviceId) > 0;
}

function remoteDeviceLabel(manifest: RemoteManifest): string {
  return manifest.deviceName ?? manifest.deviceId ?? "Remote";
}

function pushUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}

type RecoveredWorkspace = {
  conflictWsId: string;
  name: string;
  meta: JsonObject;
};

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

async function createPageConflictCopy(params: {
  workspaceId: string;
  originalPageId: string;
  loserObj: JsonObject;
  loserBytes: Uint8Array;
  sourceDeviceName: string;
  conflictAt: number;
}): Promise<ConflictCopy> {
  const shortHash = (await sha256Hex(params.loserBytes)).slice(0, 8);
  const conflictPageId = `${params.originalPageId}-conflict-${shortHash}`;
  const conflictPath = `workspaces/${params.workspaceId}/data/${conflictPageId}.json`;
  const origTitle =
    typeof params.loserObj.title === "string" && params.loserObj.title.length > 0
      ? params.loserObj.title
      : params.originalPageId;
  const title = `${origTitle} (conflicto - ${params.sourceDeviceName}, ${formatConflictDate(params.conflictAt)})`;
  const conflictObj: JsonObject = {
    ...params.loserObj,
    id: conflictPageId,
    parentId: params.loserObj.parentId ?? null,
    title,
    deletedAt: null,
    deletedRootId: null,
  };
  const bytes = enc.encode(stableJson(conflictObj));
  return {
    workspaceId: params.workspaceId,
    originalPageId: params.originalPageId,
    conflictPageId,
    conflictPath,
    title,
    sourceDeviceName: params.sourceDeviceName,
    conflictAt: params.conflictAt,
    bytes,
  };
}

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

async function mergeDatabaseObjects(params: {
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

function readWorkspacesMetaMap(bytes: Uint8Array | undefined): {
  ok: true;
  map: Map<string, JsonObject>;
} | {
  ok: false;
  message: string;
} {
  if (!bytes) return { ok: true, map: new Map() };
  const parsed = tryParseJsonObject(bytes);
  if (!parsed.ok) return parsed;
  const list = Array.isArray(parsed.value.workspaces) ? parsed.value.workspaces : [];
  const map = new Map<string, JsonObject>();
  for (const item of list) {
    if (isRecord(item) && typeof item.id === "string") {
      map.set(item.id, item);
    }
  }
  return { ok: true, map };
}

/**
 * Ejecuta la fusión pura a tres vías entre `base`, el estado local y el estado remoto.
 * Nunca muta los mapas de entrada; devuelve un `MergePlan` determinista.
 */
export async function computeThreeWayMerge(input: MergeInput): Promise<DestResult<MergePlan>> {
  const supportedVersion = input.supportedFormatVersion ?? SUPPORTED_SYNC_FORMAT_VERSION;
  const versionCheck = validateRemoteManifest(input.remoteManifest, supportedVersion);
  if (!versionCheck.ok) return versionCheck;

  const toApplyLocally = new Map<string, Uint8Array>();
  const toDeleteLocally: string[] = [];
  const toUpload = new Map<string, Uint8Array>();
  const toRemoveRemotely: string[] = [];
  const conflicts: ConflictCopy[] = [];
  const warnings: SyncWarning[] = [];

  const localShas = new Map<string, string>();
  for (const [path, bytes] of input.localFiles) {
    localShas.set(path, await sha256Hex(bytes));
  }

  const mergedTombstones = mergeTombstones(
    input.localTombstones,
    input.remoteManifest.tombstones ?? [],
    input.nowMs,
  );

  /**
   * Cuando el remoto está vacío (primera vinculación o carpeta borrada en Drive),
   * nunca interpretamos la ausencia de un archivo en remoto como una orden de
   * borrarlo localmente. Solo subimos lo local; no aplicamos cambios remotos
   * inexistentes.
   */
  const remoteIsEmpty = Object.keys(input.remoteManifest.files).length === 0;

  // 1. Evaluar lápidas de espacios de trabajo
  const handledWorkspaces = new Set<string>();
  const deletedWorkspaceIds = new Set<string>();
  const recoveredWorkspaces = new Map<string, RecoveredWorkspace>();

  const localWsMetaRes = readWorkspacesMetaMap(input.localFiles.get("app/workspaces.json"));
  const localWsMetaMap = localWsMetaRes.ok ? localWsMetaRes.map : new Map<string, JsonObject>();

  for (const tombstone of mergedTombstones) {
    if (tombstone.kind !== "workspace") continue;
    const wsId = tombstone.id;
    const wsPrefix = `workspaces/${wsId}/`;

    const localWsPaths = [...input.localFiles.keys()].filter((p) => p.startsWith(wsPrefix)).sort();
    const remoteWsPaths = Object.keys(input.remoteManifest.files).filter((p) => p.startsWith(wsPrefix)).sort();
    const existedInBase = Object.keys(input.base?.files ?? {}).some((p) => p.startsWith(wsPrefix));

    let localModifiedSinceBase = false;
    let maxLocalUpdatedAt: number | null = null;
    for (const p of localWsPaths) {
      const lSha = localShas.get(p);
      const bSha = input.base?.files[p]?.sha256;
      if (lSha !== bSha) localModifiedSinceBase = true;
      if (PAGE_PATH_RE.test(p)) {
        const parsed = tryParseJsonObject(input.localFiles.get(p)!);
        if (parsed.ok) {
          const ts = parseUpdatedAt(parsed.value.updatedAt);
          if (maxLocalUpdatedAt === null || ts > maxLocalUpdatedAt) maxLocalUpdatedAt = ts;
        }
      }
    }

    const decision = evaluateTombstone(
      mergedTombstones,
      "workspace",
      wsId,
      maxLocalUpdatedAt,
      existedInBase,
      localModifiedSinceBase,
    );

    if (decision === "delete") {
      handledWorkspaces.add(wsId);
      deletedWorkspaceIds.add(wsId);
      for (const p of localWsPaths) pushUnique(toDeleteLocally, p);
      for (const p of remoteWsPaths) pushUnique(toRemoveRemotely, p);
    } else if (decision === "preserve_conflict" && localWsPaths.length > 0) {
      handledWorkspaces.add(wsId);
      const shortHash = (
        await sha256Hex(enc.encode(`${wsId}:${input.device.deviceId}:${tombstone.deletedAt}`))
      ).slice(0, 8);
      const conflictWsId = `${wsId}-conflict-${shortHash}`;

      const wsMeta = localWsMetaMap.get(wsId);
      const origName =
        typeof wsMeta?.name === "string" && wsMeta.name.length > 0 ? wsMeta.name : wsId;
      const recoveredName = `${origName} (conflicto - ${input.device.deviceName}, ${formatConflictDate(input.nowMs)})`;

      let wsJsonBytes: Uint8Array = enc.encode(
        stableJson({ formatVersion: supportedVersion, id: conflictWsId, name: recoveredName, pageCount: 0 }),
      );

      for (const oldPath of localWsPaths) {
        const match = WS_PREFIX_RE.exec(oldPath);
        if (!match) continue;
        const rel = match[2]!;
        let bytes = input.localFiles.get(oldPath)!;
        if (rel === "workspace.json") {
          const parsedWs = tryParseJsonObject(bytes);
          if (parsedWs.ok) {
            bytes = enc.encode(stableJson({ ...parsedWs.value, id: conflictWsId, name: recoveredName }));
          }
          wsJsonBytes = bytes;
        }
        const newPath = `workspaces/${conflictWsId}/${rel}`;
        toApplyLocally.set(newPath, bytes);
        toUpload.set(newPath, bytes);
        pushUnique(toDeleteLocally, oldPath);
      }

      for (const rPath of remoteWsPaths) pushUnique(toRemoveRemotely, rPath);

      const recoveredMeta: JsonObject = {
        ...(wsMeta ?? { isCaptureDefault: false }),
        id: conflictWsId,
        name: recoveredName,
        isCaptureDefault: false,
      };
      recoveredWorkspaces.set(wsId, { conflictWsId, name: recoveredName, meta: recoveredMeta });

      conflicts.push({
        workspaceId: conflictWsId,
        originalPageId: wsId,
        conflictPageId: conflictWsId,
        conflictPath: `workspaces/${conflictWsId}/workspace.json`,
        title: recoveredName,
        sourceDeviceName: input.device.deviceName,
        conflictAt: input.nowMs,
        bytes: wsJsonBytes,
      });
    }
  }

  // 2. Recorrer todas las rutas conocidas (base, local, remoto) en orden determinista
  const allPaths = new Set<string>([
    ...Object.keys(input.base?.files ?? {}),
    ...input.localFiles.keys(),
    ...Object.keys(input.remoteManifest.files),
  ]);
  const sortedPaths = [...allPaths].sort(compareStrings);

  for (const path of sortedPaths) {
    if (path === "app/preferences.json" || path === "app/workspaces.json" || path === DICTIONARY_PATH) continue;

    const wsMatch = WS_PREFIX_RE.exec(path);
    if (wsMatch && handledWorkspaces.has(wsMatch[1]!)) continue;

    const baseSha = input.base?.files[path]?.sha256;
    const localBytes = input.localFiles.get(path);
    const localSha = localShas.get(path);
    const remoteSha = input.remoteManifest.files[path]?.sha256;
    const remoteBytes = input.remoteFiles.get(path);

    // 2a. Páginas: verificar lápida de página primero
    const pageMatch = PAGE_PATH_RE.exec(path);
    if (pageMatch) {
      const wsId = pageMatch[1]!;
      const pageId = pageMatch[2]!;
      const localObjRes = localBytes ? tryParseJsonObject(localBytes) : null;
      const localUpdatedAt = localObjRes && localObjRes.ok ? parseUpdatedAt(localObjRes.value.updatedAt) : null;
      const localModifiedSinceBase = localSha !== undefined && localSha !== baseSha;

      const decision = evaluateTombstone(
        mergedTombstones,
        "page",
        pageId,
        localUpdatedAt,
        baseSha !== undefined,
        localModifiedSinceBase,
      );

      if (decision === "delete") {
        if (localBytes !== undefined) pushUnique(toDeleteLocally, path);
        if (remoteSha !== undefined) pushUnique(toRemoveRemotely, path);
        continue;
      }

      if (decision === "preserve_conflict" && localBytes !== undefined) {
        const loserObj = localObjRes && localObjRes.ok ? localObjRes.value : { id: pageId, title: pageId };
        const conflict = await createPageConflictCopy({
          workspaceId: wsId,
          originalPageId: pageId,
          loserObj,
          loserBytes: localBytes,
          sourceDeviceName: input.device.deviceName,
          conflictAt: input.nowMs,
        });
        toApplyLocally.set(conflict.conflictPath, conflict.bytes);
        toUpload.set(conflict.conflictPath, conflict.bytes);
        conflicts.push(conflict);
        pushUnique(toDeleteLocally, path);
        if (remoteSha !== undefined) pushUnique(toRemoveRemotely, path);
        continue;
      }
    }

    // 2b. Clasificación estándar a tres vías
    if (localSha === remoteSha) continue;

    const localChanged = localSha !== baseSha;
    const remoteChanged = remoteSha !== baseSha;

    // Solo cambió remoto
    if (!localChanged && remoteChanged) {
      if (remoteSha === undefined) {
        // El archivo no existe en remoto. Si el remoto está vacío (primera sync o
        // carpeta borrada en Drive), no borramos localmente: solo se subirá lo local.
        if (localBytes !== undefined && !remoteIsEmpty) {
          pushUnique(toDeleteLocally, path);
        }
      } else if (remoteBytes !== undefined) {
        if (path.endsWith(".json")) {
          const parsed = tryParseJsonObject(remoteBytes);
          if (!parsed.ok) {
            warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: parsed.message });
            continue;
          }
        }
        toApplyLocally.set(path, remoteBytes);
      }
      continue;
    }

    // Solo cambió local
    if (localChanged && !remoteChanged) {
      if (localBytes === undefined) {
        if (remoteSha !== undefined) pushUnique(toRemoveRemotely, path);
      } else {
        toUpload.set(path, localBytes);
      }
      continue;
    }

    // Ambos cambiaron con distinto SHA-256
    if (localBytes === undefined && remoteBytes !== undefined) {
      if (path.endsWith(".json")) {
        const parsed = tryParseJsonObject(remoteBytes);
        if (!parsed.ok) {
          warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: parsed.message });
          continue;
        }
      }
      toApplyLocally.set(path, remoteBytes);
      continue;
    }

    if (localBytes !== undefined && remoteBytes === undefined) {
      if (remoteSha === undefined) {
        toUpload.set(path, localBytes);
      }
      continue;
    }

    if (localBytes === undefined || remoteBytes === undefined) continue;

    // Conflicto en página
    if (pageMatch) {
      const wsId = pageMatch[1]!;
      const pageId = pageMatch[2]!;
      const remoteParsed = tryParseJsonObject(remoteBytes);
      if (!remoteParsed.ok) {
        warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: remoteParsed.message });
        toUpload.set(path, localBytes);
        continue;
      }
      const localParsed = tryParseJsonObject(localBytes);
      if (!localParsed.ok) {
        toApplyLocally.set(path, remoteBytes);
        continue;
      }

      const remoteWins = shouldRemoteWin(
        parseUpdatedAt(localParsed.value.updatedAt),
        parseUpdatedAt(remoteParsed.value.updatedAt),
        input.device.deviceId,
        input.remoteManifest.deviceId ?? "",
      );

      if (remoteWins) {
        toApplyLocally.set(path, remoteBytes);
      } else {
        toUpload.set(path, localBytes);
      }

      const conflict = await createPageConflictCopy({
        workspaceId: wsId,
        originalPageId: pageId,
        loserObj: remoteWins ? localParsed.value : remoteParsed.value,
        loserBytes: remoteWins ? localBytes : remoteBytes,
        sourceDeviceName: remoteWins ? input.device.deviceName : remoteDeviceLabel(input.remoteManifest),
        conflictAt: input.nowMs,
      });
      toApplyLocally.set(conflict.conflictPath, conflict.bytes);
      toUpload.set(conflict.conflictPath, conflict.bytes);
      conflicts.push(conflict);
      continue;
    }

    // Conflicto / fusión en base de datos
    const dbMatch = DB_PATH_RE.exec(path);
    if (dbMatch) {
      const wsId = dbMatch[1]!;
      const remoteParsed = tryParseJsonObject(remoteBytes);
      if (!remoteParsed.ok) {
        warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: remoteParsed.message });
        toUpload.set(path, localBytes);
        continue;
      }
      const localParsed = tryParseJsonObject(localBytes);
      if (!localParsed.ok) {
        toApplyLocally.set(path, remoteBytes);
        continue;
      }

      const mergedDbBytes = await mergeDatabaseObjects({
        workspaceId: wsId,
        localDb: localParsed.value,
        remoteDb: remoteParsed.value,
        input,
        conflicts,
      });
      const mergedSha = await sha256Hex(mergedDbBytes);
      if (mergedSha !== localSha) toApplyLocally.set(path, mergedDbBytes);
      if (mergedSha !== remoteSha) toUpload.set(path, mergedDbBytes);
      continue;
    }

    // Otros archivos en ambos lados
    if (path.endsWith(".json")) {
      const remoteParsed = tryParseJsonObject(remoteBytes);
      if (!remoteParsed.ok) {
        warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: remoteParsed.message });
        toUpload.set(path, localBytes);
        continue;
      }
    }

    const remoteWins = shouldRemoteWin(
      input.nowMs,
      input.remoteManifest.updatedAt,
      input.device.deviceId,
      input.remoteManifest.deviceId ?? "",
    );
    if (remoteWins) toApplyLocally.set(path, remoteBytes);
    else toUpload.set(path, localBytes);
  }

  // 3. Fusionar app/preferences.json (T-017 + T-019)
  await mergePreferencesPath({
    input,
    localSha: localShas.get("app/preferences.json"),
    toApplyLocally,
    toUpload,
    toRemoveRemotely,
    warnings,
  });

  // 3b. Fusionar el diccionario personal (unión de palabras)
  mergeDictionaryPath({ input, localSha: localShas.get(DICTIONARY_PATH), toApplyLocally, toUpload });

  // 4. Fusionar app/workspaces.json (T-017 + T-018 + T-019)
  await mergeWorkspacesPath({
    input,
    localSha: localShas.get("app/workspaces.json"),
    deletedWorkspaceIds,
    recoveredWorkspaces,
    toApplyLocally,
    toUpload,
    warnings,
  });

  return ok({
    toApplyLocally,
    toDeleteLocally,
    toUpload,
    toRemoveRemotely,
    mergedTombstones,
    conflicts,
    warnings,
  });
}

export const DICTIONARY_PATH = "app/personal-dictionary.txt";
const canonicalWords = (b: Uint8Array | undefined): string => (b ? serializeWordList(parseWordList(utf8Decoder.decode(b))) : "");

/**
 * Diccionario personal: si solo un lado cambió, gana ese; si cambiaron los dos, se une (sin duplicados).
 * shortcut: la unión no propaga borrados cuando ambos lados editaron a la vez; revisar si se piden bajas sincronizadas.
 */
function mergeDictionaryPath(params: {
  input: MergeInput;
  localSha: string | undefined;
  toApplyLocally: Map<string, Uint8Array>;
  toUpload: Map<string, Uint8Array>;
}): void {
  const { input, localSha, toApplyLocally, toUpload } = params;
  const baseSha = input.base?.files[DICTIONARY_PATH]?.sha256;
  const remoteSha = input.remoteManifest.files[DICTIONARY_PATH]?.sha256;
  if (localSha === remoteSha) return;
  const localBytes = input.localFiles.get(DICTIONARY_PATH);
  const remoteBytes = input.remoteFiles.get(DICTIONARY_PATH);
  const localChanged = localSha !== baseSha;
  const remoteChanged = remoteSha !== baseSha;
  const local = canonicalWords(localBytes);
  let remote: string;
  try { remote = canonicalWords(remoteBytes); } catch { return; } // remoto ilegible: no se toca
  if (remoteChanged && remoteBytes === undefined) return; // eliminado o no descargado: no se borra nada local
  if (local === remote) return;
  if (localBytes === undefined || (remoteChanged && !localChanged)) {
    if (remoteBytes !== undefined) toApplyLocally.set(DICTIONARY_PATH, enc.encode(remote));
    return;
  }
  if (!remoteChanged || remoteBytes === undefined) {
    toUpload.set(DICTIONARY_PATH, enc.encode(local));
    return;
  }
  const merged = serializeWordList(parseWordList(`${local}\n${remote}`));
  if (merged !== local) toApplyLocally.set(DICTIONARY_PATH, enc.encode(merged));
  if (merged !== remote) toUpload.set(DICTIONARY_PATH, enc.encode(merged));
}

async function mergePreferencesPath(params: {
  input: MergeInput;
  localSha: string | undefined;
  toApplyLocally: Map<string, Uint8Array>;
  toUpload: Map<string, Uint8Array>;
  toRemoveRemotely: string[];
  warnings: SyncWarning[];
}): Promise<void> {
  const path = "app/preferences.json";
  const { input, localSha, toApplyLocally, toUpload, toRemoveRemotely, warnings } = params;
  const baseSha = input.base?.files[path]?.sha256;
  const localBytes = input.localFiles.get(path);
  const remoteSha = input.remoteManifest.files[path]?.sha256;
  const remoteBytes = input.remoteFiles.get(path);

  if (localSha === remoteSha) return;

  const localChanged = localSha !== baseSha;
  const remoteChanged = remoteSha !== baseSha;

  if (!localChanged && remoteChanged) {
    if (remoteBytes !== undefined) {
      const parsed = tryParseJsonObject(remoteBytes);
      if (!parsed.ok) {
        warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: parsed.message });
        return;
      }
      toApplyLocally.set(path, remoteBytes);
    }
    return;
  }

  if (localChanged && !remoteChanged) {
    if (localBytes !== undefined) toUpload.set(path, localBytes);
    else if (remoteSha !== undefined) pushUnique(toRemoveRemotely, path);
    return;
  }

  if (localBytes === undefined && remoteBytes !== undefined) {
    const parsed = tryParseJsonObject(remoteBytes);
    if (!parsed.ok) {
      warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: parsed.message });
      return;
    }
    toApplyLocally.set(path, remoteBytes);
    return;
  }

  if (localBytes !== undefined && remoteBytes === undefined) {
    if (remoteSha === undefined) toUpload.set(path, localBytes);
    return;
  }

  if (localBytes === undefined || remoteBytes === undefined) return;

  const remoteParsed = tryParseJsonObject(remoteBytes);
  if (!remoteParsed.ok) {
    warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: remoteParsed.message });
    toUpload.set(path, localBytes);
    return;
  }

  const localParsed = tryParseJsonObject(localBytes);
  const localPayload = localParsed.ok
    ? parsePortablePreferences(localParsed.value, input.nowMs, input.device.deviceId)
    : parsePortablePreferences({}, input.nowMs, input.device.deviceId);
  const remotePayload = parsePortablePreferences(
    remoteParsed.value,
    input.remoteManifest.updatedAt,
    input.remoteManifest.deviceId ?? "",
  );
  const merged = mergePortablePreferences(localPayload, remotePayload);
  const mergedBytes = enc.encode(stableJson(merged));
  const mergedSha = await sha256Hex(mergedBytes);

  if (mergedSha !== localSha) toApplyLocally.set(path, mergedBytes);
  if (mergedSha !== remoteSha) toUpload.set(path, mergedBytes);
}

async function mergeWorkspacesPath(params: {
  input: MergeInput;
  localSha: string | undefined;
  deletedWorkspaceIds: ReadonlySet<string>;
  recoveredWorkspaces: ReadonlyMap<string, RecoveredWorkspace>;
  toApplyLocally: Map<string, Uint8Array>;
  toUpload: Map<string, Uint8Array>;
  warnings: SyncWarning[];
}): Promise<void> {
  const path = "app/workspaces.json";
  const {
    input,
    localSha,
    deletedWorkspaceIds,
    recoveredWorkspaces,
    toApplyLocally,
    toUpload,
    warnings,
  } = params;

  const baseSha = input.base?.files[path]?.sha256;
  const localBytes = input.localFiles.get(path);
  const remoteSha = input.remoteManifest.files[path]?.sha256;
  const remoteBytes = input.remoteFiles.get(path);
  const hasTombstoneChanges = deletedWorkspaceIds.size > 0 || recoveredWorkspaces.size > 0;

  if (localSha === remoteSha && !hasTombstoneChanges) return;

  const localChanged = localSha !== baseSha;
  const remoteChanged = remoteSha !== baseSha;

  let remoteMap = new Map<string, JsonObject>();
  let remoteCorrupt = false;
  if (remoteBytes !== undefined) {
    const parsedRemote = readWorkspacesMetaMap(remoteBytes);
    if (!parsedRemote.ok) {
      warnings.push({ path, kind: "CORRUPT_REMOTE_FILE", message: parsedRemote.message });
      remoteCorrupt = true;
    } else {
      remoteMap = parsedRemote.map;
    }
  }

  if (!localChanged && remoteChanged && !hasTombstoneChanges) {
    if (!remoteCorrupt && remoteBytes !== undefined) {
      toApplyLocally.set(path, remoteBytes);
    }
    return;
  }

  if (localChanged && !remoteChanged && !hasTombstoneChanges) {
    if (localBytes !== undefined) toUpload.set(path, localBytes);
    return;
  }

  const parsedLocal = readWorkspacesMetaMap(localBytes);
  const localMap = parsedLocal.ok ? parsedLocal.map : new Map<string, JsonObject>();

  if (remoteCorrupt) {
    if (localBytes !== undefined && !hasTombstoneChanges) {
      toUpload.set(path, localBytes);
      return;
    }
  }

  const mergedMap = new Map<string, JsonObject>();
  const allWsIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);

  for (const wsId of allWsIds) {
    if (deletedWorkspaceIds.has(wsId)) continue;

    const recovered = recoveredWorkspaces.get(wsId);
    if (recovered) {
      mergedMap.set(recovered.conflictWsId, recovered.meta);
      continue;
    }

    const lWs = localMap.get(wsId);
    const rWs = remoteMap.get(wsId);

    if (lWs && rWs) {
      if (stableJson(lWs) === stableJson(rWs)) {
        mergedMap.set(wsId, lWs);
      } else if (!localChanged && remoteChanged) {
        mergedMap.set(wsId, rWs);
      } else if (localChanged && !remoteChanged) {
        mergedMap.set(wsId, lWs);
      } else {
        const lUpdated = lWs.updatedAt !== undefined ? parseUpdatedAt(lWs.updatedAt) : input.nowMs;
        const rUpdated =
          rWs.updatedAt !== undefined ? parseUpdatedAt(rWs.updatedAt) : input.remoteManifest.updatedAt;
        const remoteWins = shouldRemoteWin(
          lUpdated,
          rUpdated,
          input.device.deviceId,
          input.remoteManifest.deviceId ?? "",
        );
        mergedMap.set(wsId, remoteWins ? rWs : lWs);
      }
    } else if (lWs) {
      const wsExistedInBase = Object.keys(input.base?.files ?? {}).some((p) =>
        p.startsWith(`workspaces/${wsId}/`),
      );
      if (wsExistedInBase && remoteChanged && !remoteCorrupt && !localChanged) {
        continue;
      }
      mergedMap.set(wsId, lWs);
    } else if (rWs) {
      mergedMap.set(wsId, rWs);
    }
  }

  for (const recovered of recoveredWorkspaces.values()) {
    mergedMap.set(recovered.conflictWsId, recovered.meta);
  }

  const mergedList = [...mergedMap.entries()]
    .sort(([a], [b]) => compareStrings(a, b))
    .map(([, meta]) => meta);

  const mergedBytes = enc.encode(stableJson({ version: 4, workspaces: mergedList }));
  const mergedSha = await sha256Hex(mergedBytes);

  if (mergedSha !== localSha) toApplyLocally.set(path, mergedBytes);
  if (mergedSha !== remoteSha) toUpload.set(path, mergedBytes);
}
