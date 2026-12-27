// spec 018, RF-16: el diccionario del espacio pasa por el puente de Tauri. El lado nativo se simula con SQLite de Node.
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { createWorkspaceDictionaryStore, type PersonalDictionaryStore } from "@vnote/modules/spellcheck";
import { personalDictionaryStoreContract } from "@vnote/modules/spellcheck/contract/personalDictionaryStore";
import { TauriSqlStore, type Invoke } from "../databases/tauriSqlStore";

async function openDb() {
  const native = await createNodeSqliteStore(":memory:");
  const invoke: Invoke = async (cmd, args = {}) => {
    const { sql, params } = args as { sql: string; params: string[] };
    if (cmd === "db_open") return 1;
    if (cmd === "db_query") return native.query(sql, params);
    if (cmd === "db_exec") return native.exec(sql, params);
    return native.exec({ db_begin: "BEGIN", db_commit: "COMMIT", db_rollback: "ROLLBACK" }[cmd]!);
  };
  const db = await TauriSqlStore.open(invoke, "/datos/espacio.db");
  await migrate(db, migrations);
  return db;
}

personalDictionaryStoreContract("espacio sobre el puente de Tauri", () => {
  const db = openDb();
  return {
    open: (): PersonalDictionaryStore => {
      const store = db.then(createWorkspaceDictionaryStore);
      return { read: async () => (await store).read(), write: async (words) => (await store).write(words) };
    },
  };
});
