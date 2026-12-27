// Borrador de la vista de archivo completo (spec 018, RF-53): lo escrito que aún no se aplica a la página. Es de este equipo: no se respalda ni se sincroniza.
import type { SqlExecutor } from "../../db/ports/sqlStore";
import type { CodeFileChange } from "../domain/codeFiles";

const keyOf = (pageId: string) => `code.draft.${pageId}`;

/** Un borrador ilegible se borra: no hay nada que recuperar de él. */
export async function loadCodeDraft(db: SqlExecutor, pageId: string): Promise<CodeFileChange[] | null> {
  const [row] = await db.query<{ value: string }>("SELECT value FROM meta WHERE key = ?", [keyOf(pageId)]);
  if (!row) return null;
  try {
    return JSON.parse(row.value) as CodeFileChange[];
  } catch {
    await clearCodeDraft(db, pageId);
    return null;
  }
}

export async function saveCodeDraft(db: SqlExecutor, pageId: string, changes: readonly CodeFileChange[]): Promise<void> {
  await db.exec("INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)", [keyOf(pageId), JSON.stringify(changes)]);
}

export async function clearCodeDraft(db: SqlExecutor, pageId: string): Promise<void> {
  await db.exec("DELETE FROM meta WHERE key = ?", [keyOf(pageId)]);
}
