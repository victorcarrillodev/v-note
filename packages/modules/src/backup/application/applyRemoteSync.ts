import * as Y from "yjs";
import { ok, type Result } from "@vnote/shared";
import {
  HistoryService,
  SqliteSnapshotRepo,
  toYjs,
  type AssetStore,
} from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import { DICTIONARY_PATH, WORKSPACE_DICTIONARY_FILE } from "../domain/syncMerge";
import { parsePortablePreferences, toFlatPortablePreferences, type PortablePreferenceKey } from "../domain/portablePrefs";
import type { MergePlan } from "../domain/syncMerge";
import type { UnifiedAppMetadata, UnifiedWorkspaceMeta } from "./appBackupService";
import { restoreFromFiles } from "./restore";
import { DATA_FILE_RE, dec, invalid, wordsFrom } from "./remotePageRows";
import { WS_DATA_FILE_RE, WS_FILE_RE, WS_META_FILE_RE, applyIncrementalWorkspaceFiles, ensureWorkspace, readWorkspaceNameFromFiles } from "./applyWorkspaceFiles";
export type ActiveEditorGuard = {
  isPageActivelyEdited(workspaceId: string, pageId: string): boolean;
  hasUnsavedEdits?(workspaceId: string, pageId: string): boolean;
};

export type ApplyRemoteSyncDeps = {
  workspaces: WorkspaceManager;
  assetsFor: (location: string) => AssetStore;
  activeWorkspaceId?: string | null;
  editorGuard?: ActiveEditorGuard;
  onPreferencesApplied?: (prefs: Partial<Record<PortablePreferenceKey, unknown>>) => void | Promise<void>;
  /** Recibe la lista completa del diccionario personal que llegó del destino (ya fusionada) y la local con la que se fusionó. */
  onPersonalDictionaryApplied?: (words: string[], base?: string[]) => void | Promise<void>;
};

export type DeferredRemotePage = {
  workspaceId: string;
  pageId: string;
  path: string;
  bytes: Uint8Array;
  hasUnsavedEdits: boolean;
};

export type ApplyRemoteSyncResult = {
  appliedWorkspaces: string[];
  appliedPages: number;
  deletedPages: number;
  deletedWorkspaces: string[];
  activeWorkspaceDeleted: boolean;
  deferredPages: DeferredRemotePage[];
  preferencesApplied: boolean;
  updatedPagesByWorkspace: Record<string, string[]>;
};

/** Palabras que había aquí al calcular el plan; `undefined` si el plan no viene de una fusión. */
const wordsBase = (plan: MergePlan, path: string): string[] | undefined => plan.localFiles && (wordsFrom(plan.localFiles, path) ?? []);

/**
 * Aplica de forma atómica los cambios remotos de un `MergePlan` sobre SQLite, `WorkspaceManager`
 * y preferencias portables, respetando el guardia de edición activa.
 */
export async function applyRemoteSync(
  deps: ApplyRemoteSyncDeps,
  plan: MergePlan,
): Promise<Result<ApplyRemoteSyncResult>> {
  const appliedWorkspaces: string[] = [];
  const deletedWorkspaces: string[] = [];
  const deferredPages: DeferredRemotePage[] = [];
  const updatedPagesByWorkspace: Record<string, string[]> = {};
  let appliedPages = 0;
  let deletedPages = 0;
  let activeWorkspaceDeleted = false;
  let preferencesApplied = false;

  // 1. Espacios eliminados por lápida (T-044)
  const deletedWsIds = new Set<string>();
  for (const path of plan.toDeleteLocally) {
    const m = WS_META_FILE_RE.exec(path);
    if (m) deletedWsIds.add(m[1]!);
  }

  let incomingWorkspacesMeta: UnifiedWorkspaceMeta[] | null = null;
  const appWsBytes = plan.toApplyLocally.get("app/workspaces.json");
  if (appWsBytes) {
    let parsed: UnifiedAppMetadata;
    try {
      parsed = JSON.parse(dec.decode(appWsBytes)) as UnifiedAppMetadata;
    } catch {
      return invalid("app/workspaces.json está dañado");
    }
    if (!parsed || !Array.isArray(parsed.workspaces)) {
      return invalid("app/workspaces.json no es válido");
    }
    incomingWorkspacesMeta = parsed.workspaces;
  }

  const currentListRes = await deps.workspaces.list();
  if (!currentListRes.ok) return currentListRes;
  const currentById = new Map(currentListRes.value.map((w) => [w.id, w]));

  if (incomingWorkspacesMeta) {
    const incomingIds = new Set(incomingWorkspacesMeta.map((w) => w.id));
    for (const wsId of currentById.keys()) {
      if (!incomingIds.has(wsId) && plan.toDeleteLocally.some((p) => p.startsWith(`workspaces/${wsId}/`))) {
        deletedWsIds.add(wsId);
      }
    }
  }

  for (const wsId of [...deletedWsIds].sort()) {
    const existing = currentById.get(wsId);
    if (!existing) continue;
    const delRes = await deps.workspaces.delete(wsId, { typedName: existing.name });
    if (!delRes.ok) return delRes;
    deletedWorkspaces.push(wsId);
    if (deps.activeWorkspaceId === wsId) activeWorkspaceDeleted = true;
  }

  // 2. Crear o actualizar espacios (T-042)
  if (incomingWorkspacesMeta) {
    for (const meta of incomingWorkspacesMeta) {
      if (deletedWsIds.has(meta.id)) continue;
      const res = await ensureWorkspace(deps.workspaces, meta, appliedWorkspaces);
      if (!res.ok) return res;
    }
  }

  // 3. Agrupar archivos entrantes por espacio y filtrar páginas en edición activa (T-043, T-045)
  const filesByWorkspace = new Map<string, Map<string, Uint8Array>>();
  for (const [path, bytes] of plan.toApplyLocally) {
    const m = WS_FILE_RE.exec(path);
    if (!m) continue;
    const wsId = m[1]!;
    const relPath = m[2]!;
    if (deletedWsIds.has(wsId)) continue;

    const pageMatch = DATA_FILE_RE.exec(relPath);
    if (pageMatch && deps.editorGuard?.isPageActivelyEdited(wsId, pageMatch[1]!)) {
      deferredPages.push({
        workspaceId: wsId,
        pageId: pageMatch[1]!,
        path,
        bytes,
        hasUnsavedEdits: deps.editorGuard.hasUnsavedEdits?.(wsId, pageMatch[1]!) ?? false,
      });
      continue;
    }

    let wsMap = filesByWorkspace.get(wsId);
    if (!wsMap) {
      wsMap = new Map<string, Uint8Array>();
      filesByWorkspace.set(wsId, wsMap);
    }
    wsMap.set(relPath, bytes);
  }

  // Aplicar archivos por espacio
  for (const [wsId, relFiles] of [...filesByWorkspace.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const listNow = await deps.workspaces.list();
    if (!listNow.ok) return listNow;
    if (!listNow.value.some((w) => w.id === wsId)) {
      const ensured = await ensureWorkspace(
        deps.workspaces,
        {
          id: wsId,
          name: readWorkspaceNameFromFiles(relFiles, wsId),
          isCaptureDefault: listNow.value.length === 0,
        },
        appliedWorkspaces,
      );
      if (!ensured.ok) return ensured;
    }

    const opened = await deps.workspaces.open(wsId);
    if (!opened.ok) return opened;
    const assets = deps.assetsFor(opened.value.workspace.location);

    const existingCount = (await opened.value.store.query<{ n: number }>("SELECT count(*) AS n FROM pages"))[0]?.n ?? 0;
    const hasDeferredInWs = deferredPages.some((d) => d.workspaceId === wsId);
    const wsPageIds: string[] = [];
    for (const relPath of relFiles.keys()) {
      const pm = DATA_FILE_RE.exec(relPath);
      if (pm) wsPageIds.push(pm[1]!);
    }
    if (existingCount === 0 && relFiles.has("workspace.json") && !hasDeferredInWs) {
      const restored = await restoreFromFiles(relFiles, { store: opened.value.store, assets });
      if (!restored.ok) return restored;
      appliedPages += restored.value.pages;
    } else {
      const inc = await applyIncrementalWorkspaceFiles(relFiles, { store: opened.value.store, assets }, wordsBase(plan, `workspaces/${wsId}/${WORKSPACE_DICTIONARY_FILE}`));
      if (!inc.ok) return inc;
      appliedPages += inc.value.appliedPages;
    }
    if (wsPageIds.length > 0) {
      updatedPagesByWorkspace[wsId] = wsPageIds;
    }
  }

  // 3b. RF-103: la versión que perdió al combinar queda en «Versiones» (equipo de origen y fecha)
  for (const loser of plan.pageLosers ?? []) {
    const opened = await deps.workspaces.open(loser.workspaceId);
    if (!opened.ok) continue;
    const doc = new Y.Doc();
    toYjs(loser.page.blocks, doc.getXmlFragment("doc"));
    const clock = { now: () => loser.updatedAt };
    const history = new HistoryService(new SqliteSnapshotRepo(opened.value.store, clock), clock);
    await history.recordConflictVersion(loser.pageId, Y.encodeStateAsUpdate(doc), {
      sourceDeviceName: loser.sourceDeviceName,
      sourceKind: "sync_merge",
      createdAt: loser.updatedAt,
    });
  }

  // 4. Eliminar páginas marcadas por lápida (T-044)
  const pagesToDeleteByWs = new Map<string, string[]>();
  for (const path of plan.toDeleteLocally) {
    const m = WS_DATA_FILE_RE.exec(path);
    if (!m) continue;
    const wsId = m[1]!;
    const pageId = m[2]!;
    if (deletedWsIds.has(wsId)) continue;
    const list = pagesToDeleteByWs.get(wsId) ?? [];
    if (!list.includes(pageId)) list.push(pageId);
    pagesToDeleteByWs.set(wsId, list);
  }

  for (const [wsId, pageIds] of [...pagesToDeleteByWs.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const opened = await deps.workspaces.open(wsId);
    if (!opened.ok) continue;
    await opened.value.store.transaction(async (tx) => {
      await tx.exec("PRAGMA defer_foreign_keys = ON");
      for (const pageId of pageIds) {
        await tx.exec("UPDATE pages SET parent_id = NULL WHERE parent_id = ?", [pageId]);
        await tx.exec("DELETE FROM page_text WHERE page_id = ?", [pageId]);
        await tx.exec("DELETE FROM pages WHERE id = ?", [pageId]);
      }
    });
    deletedPages += pageIds.length;
  }

  // 5. Aplicar preferencias portables (T-046)
  const prefsBytes = plan.toApplyLocally.get("app/preferences.json");
  if (prefsBytes) {
    try {
      const raw: unknown = JSON.parse(dec.decode(prefsBytes));
      const parsed = parsePortablePreferences(raw);
      await deps.onPreferencesApplied?.(toFlatPortablePreferences(parsed));
      preferencesApplied = true;
    } catch {
      // Archivo de preferencias dañado: se ignora sin abortar
    }
  }

  // 6. Aplicar el diccionario personal
  const words = wordsFrom(plan.toApplyLocally, DICTIONARY_PATH);
  if (words) {
    try { await deps.onPersonalDictionaryApplied?.(words, wordsBase(plan, DICTIONARY_PATH)); } catch { /* no se pudo guardar: se ignora sin abortar */ }
  }

  return ok({
    appliedWorkspaces,
    appliedPages,
    deletedPages,
    deletedWorkspaces,
    activeWorkspaceDeleted,
    deferredPages,
    preferencesApplied,
    updatedPagesByWorkspace,
  });
}

/** Aplica una página remota diferida una vez que el editor activo terminó o guardó su edición (T-045). */
export async function applyDeferredPage(
  deps: Pick<ApplyRemoteSyncDeps, "workspaces" | "assetsFor">,
  deferred: DeferredRemotePage,
): Promise<Result<void>> {
  const opened = await deps.workspaces.open(deferred.workspaceId);
  if (!opened.ok) return opened;
  const relPath = `data/${deferred.pageId}.json`;
  const res = await applyIncrementalWorkspaceFiles(new Map([[relPath, deferred.bytes]]), {
    store: opened.value.store,
    assets: deps.assetsFor(opened.value.workspace.location),
  });
  return res.ok ? ok(undefined) : res;
}
