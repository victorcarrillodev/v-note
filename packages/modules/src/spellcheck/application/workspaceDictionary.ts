// Diccionario del espacio (spec 018, RF-16): vive en la base del propio espacio, así que se abre, se borra y se respalda con él.
import type { SqlExecutor, SqlStore } from "@vnote/modules/content";
import type { PersonalDictionaryStore } from "../ports/personalDictionaryStore";
import { parseWordList, rebaseWords, serializeWordList } from "../domain/wordList";

export const WORKSPACE_DICTIONARY_KEY = "spell.dictionary";

/** `null` si el espacio nunca usó el diccionario. */
export async function loadWorkspaceWords(db: SqlExecutor): Promise<string[] | null> {
  const [row] = await db.query<{ value: string }>("SELECT value FROM meta WHERE key = ?", [WORKSPACE_DICTIONARY_KEY]);
  return row ? parseWordList(row.value) : null;
}

/** Una lista vacía conserva la clave: así quitar la última palabra llega a los demás equipos. */
export async function saveWorkspaceWords(db: SqlExecutor, words: readonly string[]): Promise<void> {
  await db.exec("INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)", [WORKSPACE_DICTIONARY_KEY, serializeWordList(words)]);
}

/**
 * Une al espacio las palabras que llegan de un respaldo o de otro equipo, sin perder las de aquí. Con `base` (lo que
 * había al empezar la sincronización) la lista que llega ya está fusionada: solo se conserva lo cambiado desde entonces.
 */
export async function mergeWorkspaceWords(tx: SqlExecutor, incoming: readonly string[], base?: readonly string[]): Promise<void> {
  const current = await loadWorkspaceWords(tx) ?? [];
  await saveWorkspaceWords(tx, base ? rebaseWords(incoming, base, current) : [...current, ...incoming]);
}

/**
 * Almacén sobre la base del espacio. Una sincronización puede escribir en la base sin que la copia en memoria lo
 * sepa todavía: cada escritura aplica solo la diferencia con lo último visto y así no pisa esas palabras.
 */
export function createWorkspaceDictionaryStore(db: SqlStore): PersonalDictionaryStore {
  let seen: string[] = [];
  return {
    async read() {
      const words = await loadWorkspaceWords(db);
      seen = words ?? [];
      return words && [...words];
    },
    async write(words) {
      await db.transaction(async (tx) => saveWorkspaceWords(tx, rebaseWords(await loadWorkspaceWords(tx) ?? [], seen, words)));
      seen = [...words];
    },
  };
}
