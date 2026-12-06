import type { TrashEntry } from "../domain/pagesRepo";

/** Lo que la UI de la papelera necesita del espacio de trabajo; el controlador del espacio la cumple. */
export type TrashUiPort = {
  subscribe(fn: () => void): () => void;
  getSnapshot(): { readonly trash: TrashEntry[] };
  restore(id: string): Promise<unknown>;
  deleteForever(id: string, confirm: boolean): Promise<unknown>;
  emptyTrash(confirm: boolean): Promise<unknown>;
};
