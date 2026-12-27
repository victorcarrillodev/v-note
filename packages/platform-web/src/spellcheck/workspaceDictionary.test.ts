// spec 018, RF-16: el diccionario del espacio se guarda en su base, sobre el SQLite WASM real de la web.
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import { migrate, migrations } from "@vnote/modules/content";
import { createWorkspaceDictionaryStore, type PersonalDictionaryStore } from "@vnote/modules/spellcheck";
import { personalDictionaryStoreContract } from "@vnote/modules/spellcheck/contract/personalDictionaryStore";
import { WasmSqlStore, createWorkerHost, type WorkerLike } from "../databases/wasmSqlStore";

async function openDb() {
  const sqlite3 = await sqlite3InitModule();
  const host = createWorkerHost(async () => new sqlite3.oo1.DB(":memory:", "c"));
  const worker: WorkerLike = {
    onmessage: null,
    postMessage(msg: unknown) { void host(msg as Parameters<typeof host>[0]).then((res) => worker.onmessage?.({ data: res })); },
    terminate() {},
  };
  const db = await WasmSqlStore.open(worker, ":memory:");
  await migrate(db, migrations);
  return db;
}

personalDictionaryStoreContract("espacio sobre SQLite WASM (web)", () => {
  const db = openDb();
  return {
    open: (): PersonalDictionaryStore => {
      const store = db.then(createWorkspaceDictionaryStore);
      return { read: async () => (await store).read(), write: async (words) => (await store).write(words) };
    },
  };
});
