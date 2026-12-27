import { appError, err, type Clock, type Result } from "@vnote/shared";
import { importBlocks, type AssetStore, type ImportableBlock, type ImportedBlocks, type SqlStore } from "@vnote/modules/content";
import type { WorkspaceManager } from "./workspaceManager";

/**
 * Trae a una página lo que usan unos bloques copiados en otro espacio (spec 018, RF-26 y RF-27). `sourceId` viene del portapapeles,
 * así que solo sirve si está en el registro. Un origen borrado, bloqueado o en uso devuelve un error y no cambia nada.
 */
export async function importFromWorkspace<B extends ImportableBlock>(
  deps: { workspaces: WorkspaceManager; assetsFor: (location: string) => AssetStore; clock: Clock },
  sourceId: string,
  blocks: B[],
  target: { store: SqlStore; assets: AssetStore; pageId: string },
): Promise<Result<ImportedBlocks<B>>> {
  try {
    const source = await deps.workspaces.open(sourceId);
    if (!source.ok) return source;
    return await importBlocks({ blocks, source: { store: source.value.store, assets: deps.assetsFor(source.value.workspace.location) }, target, clock: deps.clock });
  } catch (e) {
    return err(appError("STORAGE", "No se pudo abrir el espacio de origen", { cause: e instanceof Error ? e.message : String(e) }));
  }
}
