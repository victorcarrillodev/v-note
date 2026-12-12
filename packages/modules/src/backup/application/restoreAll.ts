import { appError, err, ok, type Result } from "@vnote/shared";
import type { AssetStore } from "@vnote/modules/content";
import type { Workspace, WorkspaceManager } from "@vnote/modules/workspaces";
import { parseWordList } from "@vnote/modules/spellcheck";
import { DICTIONARY_PATH } from "../domain/syncMerge";
import { overwriteFromFiles, validateBackup } from "./restore";
import { restoreAsNewWorkspace } from "./restoreFlows";
import type { UnifiedAppMetadata, UnifiedWorkspaceMeta } from "./appBackupService";

const dec = new TextDecoder();

export type SplitBackup = {
  workspaces: { meta: UnifiedWorkspaceMeta; files: Map<string, Uint8Array> }[];
  preferences: Record<string, unknown>;
  /** Palabras del diccionario personal guardadas en el respaldo ([] si no hay). */
  personalDictionary: string[];
};

/** Separa un respaldo unificado en un mapa por espacio (sin el prefijo `workspaces/<id>/`) y las preferencias globales. */
export function splitUnifiedBackup(files: Map<string, Uint8Array>): Result<SplitBackup> {
  const rawMeta = files.get("app/workspaces.json");
  if (!rawMeta) return err(appError("INVALID", "El respaldo no contiene app/workspaces.json"));
  let meta: UnifiedAppMetadata;
  try {
    meta = JSON.parse(dec.decode(rawMeta)) as UnifiedAppMetadata;
  } catch {
    return err(appError("INVALID", "app/workspaces.json está dañado"));
  }
  if (!Array.isArray(meta.workspaces)) return err(appError("INVALID", "app/workspaces.json no es válido"));
  let preferences: Record<string, unknown> = {};
  const rawPrefs = files.get("app/preferences.json");
  if (rawPrefs) {
    try { preferences = JSON.parse(dec.decode(rawPrefs)) as Record<string, unknown>; } catch { /* las preferencias son opcionales */ }
  }
  let personalDictionary: string[] = [];
  const rawWords = files.get(DICTIONARY_PATH);
  if (rawWords) {
    try { personalDictionary = parseWordList(dec.decode(rawWords)); } catch { /* el diccionario es opcional */ }
  }
  const workspaces = meta.workspaces.map((m) => {
    const prefix = `workspaces/${m.id}/`;
    const own = new Map<string, Uint8Array>();
    for (const [p, b] of files) if (p.startsWith(prefix)) own.set(p.slice(prefix.length), b);
    return { meta: m, files: own };
  });
  return ok({ workspaces, preferences, personalDictionary });
}

async function isWorkspaceEmpty(mgr: WorkspaceManager, id: string): Promise<boolean> {
  const opened = await mgr.open(id);
  if (!opened.ok) return false;
  try {
    const rows = await opened.value.store.query<{ n: number }>("SELECT count(*) AS n FROM pages");
    return (rows[0]?.n ?? 0) === 0;
  } catch {
    return false;
  }
}

/**
 * Restaura y reconcilia TODOS los espacios de un respaldo unificado conservando su identidad exacta (`id`, `name`, `color`),
 * sin leyendas «(restaurado)» y sin clonar espacios que ya existen localmente:
 * - Si un espacio ya existe con el mismo `id`, lo actualiza atómicamente in-place.
 * - Si existe un espacio local vacío (0 páginas) con el mismo nombre y otro `id`, lo absorbe en lugar de dejar un duplicado vacío.
 * - Si existe otro espacio local con páginas propias, se conserva intacto (Constitución, art. 5).
 */
export async function restoreAllFromBackup(
  mgr: WorkspaceManager,
  assetsFor: (location: string) => AssetStore,
  files: Map<string, Uint8Array>,
): Promise<Result<{ restored: Workspace[]; failed: { name: string; message: string }[]; preferences: Record<string, unknown>; personalDictionary: string[] }>> {
  const split = splitUnifiedBackup(files);
  if (!split.ok) return split;

  return mgr.withoutWriteNotification(async () => {
    const existingRes = await mgr.list();
    if (!existingRes.ok) return existingRes;
    const incomingIds = new Set(split.value.workspaces.map((w) => w.meta.id));
    const absorbedIds = new Set<string>();
    const restoredIds: string[] = [];
    const failed: { name: string; message: string }[] = [];

    for (const w of split.value.workspaces) {
      const valid = await validateBackup(w.files);
      if (!valid.ok) {
        failed.push({ name: w.meta.name, message: valid.error.message });
        continue;
      }

      const curListRes = await mgr.list();
      const curList = curListRes.ok ? curListRes.value : [];
      const sameId = curList.find((x) => x.id === w.meta.id);

      if (sameId) {
        const opened = await mgr.open(sameId.id);
        if (!opened.ok) {
          failed.push({ name: w.meta.name, message: opened.error.message });
          continue;
        }
        const up = await overwriteFromFiles(w.files, { store: opened.value.store, assets: assetsFor(sameId.location) });
        if (!up.ok) {
          failed.push({ name: w.meta.name, message: up.error.message });
          continue;
        }
        if (sameId.name !== w.meta.name) await mgr.rename(sameId.id, w.meta.name);
        if (sameId.color !== w.meta.color) await mgr.setColor(sameId.id, w.meta.color);
        restoredIds.push(sameId.id);
        continue;
      }

      // Si hay un espacio local recién creado y vacío (0 páginas) con el mismo nombre y sin id en el respaldo, lo absorbemos.
      for (const candidate of curList) {
        if (candidate.name === w.meta.name && !incomingIds.has(candidate.id)) {
          if (await isWorkspaceEmpty(mgr, candidate.id)) {
            const del = await mgr.delete(candidate.id, { typedName: candidate.name });
            if (del.ok) absorbedIds.add(candidate.id);
            break;
          }
        }
      }

      const r = await restoreAsNewWorkspace(mgr, assetsFor, w.files, {
        id: w.meta.id,
        name: w.meta.name,
        ...(w.meta.color ? { color: w.meta.color } : {}),
      });
      if (r.ok) {
        restoredIds.push(r.value.workspace.id);
      } else {
        failed.push({ name: w.meta.name, message: r.error.message });
      }
    }

    // Solo reasignamos el predeterminado de captura si ningún espacio local ajeno lo tenía ya.
    const hadUnrelatedDefault = existingRes.value.some(
      (x) => x.isCaptureDefault && !incomingIds.has(x.id) && !absorbedIds.has(x.id),
    );
    if (!hadUnrelatedDefault) {
      const wantedDefault = split.value.workspaces.find((w) => w.meta.isCaptureDefault && restoredIds.includes(w.meta.id));
      if (wantedDefault) {
        await mgr.setCaptureDefault(wantedDefault.meta.id).catch(() => null);
      }
    }

    const finalListRes = await mgr.list();
    const byId = new Map((finalListRes.ok ? finalListRes.value : []).map((x) => [x.id, x]));
    const restored = restoredIds.map((id) => byId.get(id)).filter((x): x is Workspace => x !== undefined);
    return ok({ restored, failed, preferences: split.value.preferences, personalDictionary: split.value.personalDictionary });
  });
}
