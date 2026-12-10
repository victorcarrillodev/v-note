export type RollbackMeta = {
  id: string;
  createdAt: number;
  reason: string;
  workspaceCount: number;
  pageCount: number;
};

/** Puerto local para guardar, consultar y podar puntos de seguridad locales (rollback) antes de restauraciones destructivas. */
export interface RollbackStore {
  save(meta: RollbackMeta, files: Map<string, Uint8Array>): Promise<void>;
  latest(): Promise<RollbackMeta | null>;
  load(id: string): Promise<Map<string, Uint8Array> | null>;
  prune(keepLast: number): Promise<void>;
}
