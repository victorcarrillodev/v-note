import { ok, stableJson } from "@vnote/shared";
import {
  sha256Hex,
  validateRemoteManifest,
  type DestResult,
} from "./destination";
import { evaluateTombstone, mergeTombstones } from "./tombstones";
import { type ConflictCopy, DB_PATH_RE, type JsonObject, type MergeInput, type MergePlan, PAGE_PATH_RE, type RecoveredWorkspace, SUPPORTED_SYNC_FORMAT_VERSION, type SyncWarning, WS_PREFIX_RE, compareStrings, enc, formatConflictDate, parseUpdatedAt, pushUnique, remoteDeviceLabel, shouldRemoteWin, tryParseJsonObject } from "./syncMergeShared";
import { mergeDatabaseObjects } from "./syncMergeDatabases";
import { isDictionaryPath, mergeDictionaryPath, mergePreferencesPath, mergeWorkspacesPath, readWorkspacesMetaMap } from "./syncMergeAppFiles";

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
    if (path === "app/preferences.json" || path === "app/workspaces.json") continue; // se fusionan al final

    const wsMatch = WS_PREFIX_RE.exec(path);
    if (wsMatch && handledWorkspaces.has(wsMatch[1]!)) continue;
    // Diccionarios (el global y el de cada espacio): unión de palabras.
    const wsFile = wsMatch && `workspaces/${wsMatch[1]!}/workspace.json`;
    const wsRemoved = wsFile !== null && input.base?.files[wsFile] !== undefined && input.remoteManifest.files[wsFile] === undefined;
    if (isDictionaryPath(path) && !wsRemoved) {
      mergeDictionaryPath({ path, input, localSha: localShas.get(path), toApplyLocally, toUpload });
      continue;
    }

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
    localFiles: input.localFiles,
    toApplyLocally,
    toDeleteLocally,
    toUpload,
    toRemoveRemotely,
    mergedTombstones,
    conflicts,
    warnings,
  });
}
export { SUPPORTED_SYNC_FORMAT_VERSION } from "./syncMergeShared";
export type { ConflictCopy, MergeInput, MergePlan, SyncDeviceInfo, SyncWarning } from "./syncMergeShared";
export { DICTIONARY_PATH, WORKSPACE_DICTIONARY_FILE } from "./syncMergeAppFiles";
