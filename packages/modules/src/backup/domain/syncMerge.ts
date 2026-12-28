import { ok, stableJson } from "@vnote/shared";
import { blocksToMarkdown } from "@vnote/modules/export";
import {
  sha256Hex,
  validateRemoteManifest,
  type DestResult,
} from "./destination";
import { evaluateTombstone, mergeTombstones } from "./tombstones";
import {
  COLLECTION_PATH_RE,
  type ConflictCopy,
  DB_PATH_RE,
  type JsonObject,
  type MergeInput,
  type MergePlan,
  PAGE_PATH_RE,
  type PageLoserRecord,
  type RecoveredWorkspace,
  SUPPORTED_SYNC_FORMAT_VERSION,
  type SyncWarning,
  WS_PREFIX_RE,
  compareStrings,
  enc,
  formatConflictDate,
  parseUpdatedAt,
  pushUnique,
  remoteDeviceLabel,
  shouldRemoteWin,
  tryParseJsonObject,
} from "./syncMergeShared";
import { mergeDatabaseObjects } from "./syncMergeDatabases";
import { isDictionaryPath, mergeDictionaryPath, mergePreferencesPath, mergeWorkspacesPath, readWorkspacesMetaMap } from "./syncMergeAppFiles";
import { mergeSerializedPage, type SerializedPage } from "./mergePage";
import { mergeAssetNotesJson, mergeRemindersJson, mergeStickiesJson, mergeTagsJson } from "./mergeCollections";
import { buildPagePaths } from "./paths";

function isSerializedPage(obj: JsonObject): obj is SerializedPage {
  return Array.isArray(obj.blocks);
}

function removeString(list: string[], value: string): void {
  const idx = list.indexOf(value);
  if (idx !== -1) list.splice(idx, 1);
}

function isMdPathForPage(relPath: string, pageId: string): boolean {
  if (!relPath.startsWith("pages/") || !relPath.endsWith(".md")) return false;
  const fileName = relPath.slice(relPath.lastIndexOf("/") + 1, -3);
  const sepIdx = fileName.lastIndexOf("--");
  if (sepIdx === -1) return false;
  const suffix = fileName.slice(sepIdx + 2);
  const cleanId = pageId.replace(/-/g, "").toLowerCase();
  if (cleanId.length <= 8) return suffix === cleanId;
  return suffix.length >= 8 && suffix.length <= cleanId.length && cleanId.startsWith(suffix);
}

/**
 * Regenera los archivos `.md` derivados para páginas combinadas (Spec 018 §8, T-113)
 * en lugar de dejar que el fallback LWW elija a ciegas la copia local.
 */
async function regenerateMergedMarkdown(params: {
  mergedPagesByWs: ReadonlyMap<string, ReadonlyMap<string, SerializedPage>>;
  allPaths: ReadonlySet<string>;
  input: MergeInput;
  localShas: ReadonlyMap<string, string>;
  toApplyLocally: Map<string, Uint8Array>;
  toDeleteLocally: string[];
  toUpload: Map<string, Uint8Array>;
  toRemoveRemotely: string[];
}): Promise<void> {
  const {
    mergedPagesByWs,
    allPaths,
    input,
    localShas,
    toApplyLocally,
    toDeleteLocally,
    toUpload,
    toRemoveRemotely,
  } = params;

  for (const [wsId, mergedPages] of mergedPagesByWs) {
    const mdPrefix = `workspaces/${wsId}/pages/`;
    const wsMdPaths: string[] = [];
    for (const p of allPaths) {
      if (p.startsWith(mdPrefix) && p.endsWith(".md")) wsMdPaths.push(p);
    }
    if (wsMdPaths.length === 0) continue;

    const deletedSet = new Set(toDeleteLocally);
    const livePages: { id: string; title: string; parentId: string | null; position: string; page: SerializedPage }[] = [];

    for (const p of allPaths) {
      const m = PAGE_PATH_RE.exec(p);
      if (!m || m[1] !== wsId) continue;
      if (deletedSet.has(p) && !toApplyLocally.has(p)) continue;
      const bytes = toApplyLocally.get(p) ?? toUpload.get(p) ?? input.localFiles.get(p) ?? input.remoteFiles.get(p);
      if (!bytes) continue;
      const parsed = tryParseJsonObject(bytes);
      if (!parsed.ok || !isSerializedPage(parsed.value)) continue;
      const obj = parsed.value;
      if (obj.deletedAt !== null && obj.deletedAt !== undefined) continue;
      const pageId = m[2]!;
      livePages.push({
        id: pageId,
        title: typeof obj.title === "string" ? obj.title : pageId,
        parentId: typeof obj.parentId === "string" && obj.parentId !== pageId ? obj.parentId : null,
        position: typeof obj.position === "string" ? obj.position : "a0",
        page: obj,
      });
    }

    const finalMdPaths = buildPagePaths(livePages);
    const finalMdSet = new Set<string>();
    for (const rel of finalMdPaths.values()) {
      finalMdSet.add(`workspaces/${wsId}/${rel}`);
    }

    const liveById = new Map(livePages.map((p) => [p.id, p.page]));
    const pagesToSync = new Set<string>(mergedPages.keys());
    for (const [pageId, rel] of finalMdPaths) {
      const full = `workspaces/${wsId}/${rel}`;
      if (!input.localFiles.has(full) && input.remoteManifest.files[full] === undefined) {
        pagesToSync.add(pageId);
      }
    }

    for (const pageId of pagesToSync) {
      // Limpiar rutas `.md` obsoletas de esta página (p. ej. si cambió el título, el padre o se mandó a papelera)
      for (const existingPath of wsMdPaths) {
        if (finalMdSet.has(existingPath)) continue;
        const rel = existingPath.slice(`workspaces/${wsId}/`.length);
        if (!isMdPathForPage(rel, pageId)) continue;
        toApplyLocally.delete(existingPath);
        toUpload.delete(existingPath);
        if (input.localFiles.has(existingPath)) pushUnique(toDeleteLocally, existingPath);
        if (input.remoteManifest.files[existingPath] !== undefined) pushUnique(toRemoveRemotely, existingPath);
      }

      const newRel = finalMdPaths.get(pageId);
      const page = liveById.get(pageId);
      if (!newRel || !page) continue;

      const newFullPath = `workspaces/${wsId}/${newRel}`;
      const description = typeof page.description === "string" ? page.description : null;
      let mdText: string;
      try {
        mdText = blocksToMarkdown(page.blocks, description);
      } catch {
        continue;
      }
      const mdBytes = enc.encode(mdText);
      const mdSha = await sha256Hex(mdBytes);

      removeString(toDeleteLocally, newFullPath);
      removeString(toRemoveRemotely, newFullPath);

      if (mdSha !== localShas.get(newFullPath)) toApplyLocally.set(newFullPath, mdBytes);
      else toApplyLocally.delete(newFullPath);

      if (mdSha !== input.remoteManifest.files[newFullPath]?.sha256) toUpload.set(newFullPath, mdBytes);
      else toUpload.delete(newFullPath);
    }
  }
}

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
export async function computeThreeWayMerge(
  input: MergeInput,
): Promise<DestResult<MergePlan & { pageLosers: PageLoserRecord[] }>> {
  const supportedVersion = input.supportedFormatVersion ?? SUPPORTED_SYNC_FORMAT_VERSION;
  const versionCheck = validateRemoteManifest(input.remoteManifest, supportedVersion);
  if (!versionCheck.ok) return versionCheck;

  const toApplyLocally = new Map<string, Uint8Array>();
  const toDeleteLocally: string[] = [];
  const toUpload = new Map<string, Uint8Array>();
  const toRemoveRemotely: string[] = [];
  const conflicts: ConflictCopy[] = [];
  const pageLosers: PageLoserRecord[] = [];
  const warnings: SyncWarning[] = [];
  const mergedPagesByWs = new Map<string, Map<string, SerializedPage>>();
  const localDeviceName =
    input.localDeviceName || input.device.deviceName || input.device.deviceId || "Este equipo";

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

    // Fusión de página por bloques y propiedades (Spec 018 §8, RF-97..103, RF-111)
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

      if (isSerializedPage(localParsed.value) && isSerializedPage(remoteParsed.value)) {
        const baseBytes = input.baseFiles?.get(path);
        const baseParsed = baseBytes ? tryParseJsonObject(baseBytes) : null;
        const basePage =
          baseParsed && baseParsed.ok && isSerializedPage(baseParsed.value) ? baseParsed.value : undefined;

        const merged = mergeSerializedPage({
          ...(basePage ? { base: basePage } : {}),
          local: localParsed.value,
          remote: remoteParsed.value,
          localDeviceName,
          remoteDeviceName: remoteDeviceLabel(input.remoteManifest),
        });
        const mergedBytes = enc.encode(stableJson(merged.merged));
        const mergedSha = await sha256Hex(mergedBytes);

        if (merged.changedFromLocal || mergedSha !== localSha) {
          toApplyLocally.set(path, mergedBytes);
        }
        if (merged.changedFromRemote || mergedSha !== remoteSha) {
          toUpload.set(path, mergedBytes);
        }
        if (merged.loserSnapshot) {
          pageLosers.push({
            workspaceId: wsId,
            pageId,
            page: merged.loserSnapshot.page,
            sourceDeviceName: merged.loserSnapshot.deviceName,
            updatedAt: merged.loserSnapshot.updatedAt,
          });
        }
        let wsMerged = mergedPagesByWs.get(wsId);
        if (!wsMerged) {
          wsMerged = new Map<string, SerializedPage>();
          mergedPagesByWs.set(wsId, wsMerged);
        }
        wsMerged.set(pageId, merged.merged);
        continue;
      }

      // Solo si el JSON de página no es combinable con seguridad (falta `blocks`, RF-108), copia de conflicto defensiva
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
        sourceDeviceName: remoteWins ? localDeviceName : remoteDeviceLabel(input.remoteManifest),
        conflictAt: input.nowMs,
      });
      toApplyLocally.set(conflict.conflictPath, conflict.bytes);
      toUpload.set(conflict.conflictPath, conflict.bytes);
      conflicts.push(conflict);
      continue;
    }

    // Fusión en base de datos (T-111: con base si existe y sin ConflictCopy fantasma)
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

      const baseBytes = input.baseFiles?.get(path);
      const baseParsed = baseBytes ? tryParseJsonObject(baseBytes) : null;
      const mergedDbBytes = await mergeDatabaseObjects({
        workspaceId: wsId,
        ...(baseParsed && baseParsed.ok ? { baseDb: baseParsed.value } : {}),
        localDb: localParsed.value,
        remoteDb: remoteParsed.value,
        input,
      });
      const mergedSha = await sha256Hex(mergedDbBytes);
      if (mergedSha !== localSha) toApplyLocally.set(path, mergedDbBytes);
      if (mergedSha !== remoteSha) toUpload.set(path, mergedDbBytes);
      continue;
    }

    // Colecciones del espacio: fusión por elemento (Spec 018 §8, T-110, RF-102/111)
    const collectionMatch = COLLECTION_PATH_RE.exec(path);
    if (collectionMatch) {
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
      const kind = collectionMatch[2]!;
      const baseBytes = input.baseFiles?.get(path);
      // Fallback de timestamp en 0 para preservar conmutatividad estricta (los elementos con `updated_at`/`updatedAt` usan el suyo; sin él desempatan por JSON canónico, nunca «local gana»).
      const mergedBytes =
        kind === "stickies.json"
          ? mergeStickiesJson(baseBytes, localBytes, remoteBytes, 0, 0)
          : kind === "tags.json"
            ? mergeTagsJson(baseBytes, localBytes, remoteBytes, 0, 0)
            : kind === "reminders.json"
              ? mergeRemindersJson(baseBytes, localBytes, remoteBytes, 0, 0)
              : mergeAssetNotesJson(baseBytes, localBytes, remoteBytes, 0, 0);
      const mergedSha = await sha256Hex(mergedBytes);
      if (mergedSha !== localSha) toApplyLocally.set(path, mergedBytes);
      if (mergedSha !== remoteSha) toUpload.set(path, mergedBytes);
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

  // 2c. Regenerar archivos `.md` derivados de páginas combinadas (Spec 018 §8)
  if (mergedPagesByWs.size > 0) {
    await regenerateMergedMarkdown({
      mergedPagesByWs,
      allPaths,
      input,
      localShas,
      toApplyLocally,
      toDeleteLocally,
      toUpload,
      toRemoveRemotely,
    });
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
    pageLosers,
    warnings,
  });
}
export { SUPPORTED_SYNC_FORMAT_VERSION } from "./syncMergeShared";
export type { ConflictCopy, MergeInput, MergePlan, PageLoserRecord, SyncDeviceInfo, SyncWarning } from "./syncMergeShared";
export { DICTIONARY_PATH, WORKSPACE_DICTIONARY_FILE } from "./syncMergeAppFiles";
