import { parseWordList, serializeWordList } from "@vnote/modules/spellcheck";
import { stableJson } from "@vnote/shared";
import {
  sha256Hex,
} from "./destination";
import { mergePortablePreferences, parsePortablePreferences } from "./portablePrefs";
import { type JsonObject, type MergeInput, type RecoveredWorkspace, type SyncWarning, compareStrings, enc, isRecord, parseUpdatedAt, pushUnique, shouldRemoteWin, tryParseJsonObject, utf8Decoder } from "./syncMergeShared";

// Fusión de los archivos globales de la app: diccionario, preferencias y lista de espacios (spec 013, T-008: movido sin cambios desde syncMerge.ts).

export function readWorkspacesMetaMap(bytes: Uint8Array | undefined): {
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

export const DICTIONARY_PATH = "app/personal-dictionary.txt";
/** Diccionario de un espacio, dentro de su carpeta (spec 018, RF-16). */
export const WORKSPACE_DICTIONARY_FILE = "dictionary.txt";
export const isDictionaryPath = (path: string): boolean => path === DICTIONARY_PATH || /^workspaces\/[^/]+\/dictionary\.txt$/.test(path);
const canonicalWords = (b: Uint8Array | undefined): string => (b ? serializeWordList(parseWordList(utf8Decoder.decode(b))) : "");

/**
 * Diccionario personal o de un espacio: si solo un lado cambió, gana ese; si cambiaron los dos, se une (sin duplicados).
 * shortcut: la unión no propaga borrados cuando ambos lados editaron a la vez. La base solo guarda hashes, no las palabras;
 * para bajas sincronizadas habría que guardar la lista base en el estado local (reconfirmado en spec 013, T-016).
 * Un archivo vacío es una lista más («se quitaron todas»); que falte solo dice que nunca se usó o que lo quitó una
 * versión que no lo conoce, así que no borra nada.
 */
export function mergeDictionaryPath(params: {
  path: string;
  input: MergeInput;
  localSha: string | undefined;
  toApplyLocally: Map<string, Uint8Array>;
  toUpload: Map<string, Uint8Array>;
}): void {
  const { path, input, localSha, toApplyLocally, toUpload } = params;
  const baseSha = input.base?.files[path]?.sha256;
  const remoteSha = input.remoteManifest.files[path]?.sha256;
  if (localSha === remoteSha) return;
  const localBytes = input.localFiles.get(path);
  const remoteBytes = input.remoteFiles.get(path);
  const localChanged = localSha !== baseSha;
  const remoteChanged = remoteSha !== baseSha;
  const local = canonicalWords(localBytes);
  let remote: string;
  try { remote = canonicalWords(remoteBytes); } catch { return; } // remoto ilegible: no se toca
  if (remoteChanged && remoteBytes === undefined) { // eliminado o no descargado: no se borra nada local
    if (remoteSha === undefined && localBytes !== undefined) toUpload.set(path, localBytes); // el manifiesto lo sigue nombrando: tiene que existir
    return;
  }
  if (localBytes && remoteBytes && local === remote) return;
  if (localBytes === undefined || (remoteChanged && !localChanged)) {
    if (remoteBytes !== undefined) toApplyLocally.set(path, enc.encode(remote));
    return;
  }
  if (!remoteChanged || remoteBytes === undefined) {
    toUpload.set(path, enc.encode(local));
    return;
  }
  const merged = serializeWordList(parseWordList(`${local}\n${remote}`));
  if (merged !== local) toApplyLocally.set(path, enc.encode(merged));
  if (merged !== remote) toUpload.set(path, enc.encode(merged));
}

export async function mergePreferencesPath(params: {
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

export async function mergeWorkspacesPath(params: {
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

  // Solo un espacio puede ser predeterminado de captura en WorkspaceManager; deduplicar por orden de id.
  let seenCaptureDefault = false;
  const normalizedList = mergedList.map((meta) => {
    if (meta.isCaptureDefault !== true) return meta;
    if (!seenCaptureDefault) {
      seenCaptureDefault = true;
      return meta;
    }
    return { ...meta, isCaptureDefault: false };
  });

  const mergedBytes = enc.encode(stableJson({ version: 4, workspaces: normalizedList }));
  const mergedSha = await sha256Hex(mergedBytes);

  if (mergedSha !== localSha) toApplyLocally.set(path, mergedBytes);
  if (mergedSha !== remoteSha) toUpload.set(path, mergedBytes);
}
