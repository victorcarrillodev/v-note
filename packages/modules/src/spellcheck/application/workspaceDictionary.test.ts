import { describe, it, expect } from "vitest";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { PersonalDictionary } from "./personalDictionary";
import { createWorkspaceDictionaryStore, loadWorkspaceWords, mergeWorkspaceWords } from "./workspaceDictionary";

async function make() {
  const db = await createNodeSqliteStore(":memory:");
  await migrate(db, migrations);
  const dict = new PersonalDictionary(createWorkspaceDictionaryStore(db));
  await dict.load();
  return { db, dict };
}

describe("diccionario del espacio", () => {
  it("una palabra agregada antes de recargar no pisa las que escribió la sincronización", async () => {
    const { db, dict } = await make();
    await dict.add("alfa");
    await mergeWorkspaceWords(db, ["alfa", "remota"], ["alfa"]);
    await dict.add("nueva");
    expect(await loadWorkspaceWords(db)).toEqual(["alfa", "nueva", "remota"]);
    await dict.load();
    expect(dict.list()).toEqual(["alfa", "nueva", "remota"]);
    await dict.remove("remota");
    expect(await loadWorkspaceWords(db)).toEqual(["alfa", "nueva"]);
  });
  it("con la lista de partida conserva lo agregado durante la sincronización y aplica las bajas remotas", async () => {
    const { db, dict } = await make();
    await dict.add("alfa"); await dict.add("baja"); await dict.add("enmedio");
    await mergeWorkspaceWords(db, ["alfa", "remota"], ["alfa", "baja"]);
    expect(await loadWorkspaceWords(db)).toEqual(["alfa", "enmedio", "remota"]);
  });
  it("sin lista de partida solo une", async () => {
    const { db, dict } = await make();
    await dict.add("alfa");
    await mergeWorkspaceWords(db, ["remota"]);
    expect(await loadWorkspaceWords(db)).toEqual(["alfa", "remota"]);
  });
  it("quitar la última palabra deja el diccionario vacío, que no es lo mismo que no haberlo usado nunca", async () => {
    const { db, dict } = await make();
    expect(await loadWorkspaceWords(db)).toBeNull();
    await dict.add("alfa"); await dict.remove("alfa");
    expect(await loadWorkspaceWords(db)).toEqual([]);
  });
});
