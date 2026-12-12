// Edición de la estructura de una base: opciones, relaciones, rollups, fórmulas, archivos y columnas.
import { describe, it, expect } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FakeClock } from "@vnote/shared";
import { migrate, migrations, DatabaseService, type AssetStore } from "@vnote/modules/content";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { choose } from "@vnote/shared/testing";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { DatabaseController } from "./databaseController";
import { DatabaseView } from "./DatabaseView";
import { DatabaseAssetsContext } from "./AssetsContext";

const must = <T,>(r: { ok: boolean; value?: T; error?: { message: string } }): T => { if (!r.ok) throw new Error(r.error?.message); return r.value as T; };

const assets: AssetStore = {
  put: async (data) => ({ hash: "a".repeat(64), size: data.length }),
  get: async () => null, has: async () => true, delete: async () => {}, list: async () => [],
};

async function setup(prepare: (dbs: DatabaseService, id: string) => Promise<void> = async () => {}) {
  const store = await createNodeSqliteStore(":memory:");
  await migrate(store, migrations);
  const clock = new FakeClock(Date.UTC(2026, 2, 5, 12));
  const dbs = new DatabaseService(store, clock);
  const d = must(await dbs.createDatabase({ name: "Ejercicios" }));
  must(await dbs.addRow(d.id, { title: "F" }));
  await prepare(dbs, d.id);
  const c = (await DatabaseController.forPage(store, clock, d.pageId!))!;
  await renderWithI18n(<DatabaseAssetsContext.Provider value={assets}><DatabaseView controller={c} showTitle={false} /></DatabaseAssetsContext.Provider>);
  const user = userEvent.setup();
  const prop = (name: string) => c.getSnapshot().properties.find((p) => p.name === name)!;
  const value = (name: string) => c.getSnapshot().result!.rows[0]!.values[prop(name).id];
  const menu = (name: string) => user.click(screen.getByRole("button", { name: `Opciones de la propiedad ${name}` }));
  return { c, dbs, d, user, prop, value, menu };
}
const newProperty = async (user: ReturnType<typeof userEvent.setup>, name: string, type: string) => {
  await user.click(screen.getByRole("button", { name: "Nueva propiedad" }));
  await user.type(screen.getByLabelText("Nombre de la propiedad"), name);
  await choose(user, screen.getByLabelText("Tipo de propiedad"), type);
};
const submit = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Añadir propiedad" }));

describe("opciones de selección", () => {
  it("se crean, renombran, colorean y borran desde el menú de la columna", async () => {
    const { user, prop, menu } = await setup(async (dbs, id) => { must(await dbs.addProperty(id, { name: "Tema", type: "select" })); });
    await menu("Tema");
    await user.type(screen.getByLabelText("Nueva opción"), "Redes{Enter}");
    await waitFor(() => expect(prop("Tema").config.options?.map((o) => o.name)).toEqual(["Redes"]));
    const input = screen.getByLabelText("Nombre de la opción Redes");
    await user.clear(input); await user.type(input, "SO{Enter}");
    await waitFor(() => expect(prop("Tema").config.options?.[0]?.name).toBe("SO"));
    await choose(user, screen.getByLabelText("Color de SO"), "success");
    await waitFor(() => expect(prop("Tema").config.options?.[0]?.color).toBe("success"));
    await user.click(screen.getByRole("button", { name: "Eliminar la opción SO" }));
    await user.click(screen.getByRole("button", { name: "Confirmar eliminar SO" }));
    await waitFor(() => expect(prop("Tema").config.options).toEqual([]));
  });
  it("en selección múltiple se crea una opción desde la celda y queda marcada", async () => {
    const { user, prop, value } = await setup(async (dbs, id) => { must(await dbs.addProperty(id, { name: "Etq", type: "multi_select" })); });
    await user.click(screen.getByRole("button", { name: "Elegir Etq" }));
    await user.type(screen.getByLabelText("Nueva opción"), "Examen{Enter}");
    await waitFor(() => expect(value("Etq")).toEqual([prop("Etq").config.options![0]!.id]));
  });
});

describe("relaciones y rollups", () => {
  const withSubjects = async (dbs: DatabaseService) => {
    const m = must(await dbs.createDatabase({ name: "Materias" }));
    must(await dbs.addRow(m.id, { title: "Álgebra" }));
  };
  it("se crea la relación, se elige la fila y el rollup la cuenta", async () => {
    const { user, value, c } = await setup(withSubjects);
    await newProperty(user, "Materia", "relation");
    await choose(user, screen.getByLabelText("Base relacionada"), "Materias");
    await user.type(screen.getByLabelText("Nombre de la columna en la otra base"), "Ejercicios");
    await submit(user);
    await user.click(await screen.findByRole("button", { name: "Elegir Materia" }));
    await user.click(screen.getByRole("checkbox", { name: "Álgebra" }));
    await waitFor(() => expect(value("Materia")).toHaveLength(1));
    await user.keyboard("{Escape}");
    await newProperty(user, "Cuántas", "rollup");
    await submit(user);
    await waitFor(() => expect(c.getSnapshot().properties.map((p) => p.name)).toContain("Cuántas"));
    await waitFor(() => expect(value("Cuántas")).toBe(1));
  });
});

describe("columnas", () => {
  it("se edita una fórmula existente", async () => {
    const { user, value, menu } = await setup(async (dbs, id) => { must(await dbs.addFormula(id, { name: "Calc", expression: "1 + 1" })); });
    await menu("Calc");
    const input = screen.getByLabelText("Fórmula");
    await user.clear(input); await user.type(input, "2 + 3");
    await user.click(screen.getByRole("button", { name: "Guardar fórmula" }));
    await waitFor(() => expect(value("Calc")).toBe(5));
  });
  it("se mueven a la derecha", async () => {
    const { user, c, menu } = await setup(async (dbs, id) => { must(await dbs.addProperty(id, { name: "A", type: "text" })); must(await dbs.addProperty(id, { name: "B", type: "text" })); });
    await menu("A");
    await user.click(screen.getByRole("button", { name: "Mover a la derecha" }));
    await waitFor(() => expect(c.getSnapshot().properties.map((p) => p.name)).toEqual(["B", "A"]));
  });
  it("borrar pide confirmación", async () => {
    const { user, c, menu } = await setup(async (dbs, id) => { must(await dbs.addProperty(id, { name: "A", type: "text" })); });
    await menu("A");
    await user.click(screen.getByRole("button", { name: "Eliminar propiedad" }));
    expect(c.getSnapshot().properties).toHaveLength(1);
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Eliminar propiedad" }));
    await waitFor(() => expect(c.getSnapshot().properties).toHaveLength(0));
  });
  it("se adjunta y se quita un archivo", async () => {
    const { user, value } = await setup(async (dbs, id) => { must(await dbs.addProperty(id, { name: "Docs", type: "files" })); });
    await user.upload(screen.getByLabelText("Adjuntar en Docs"), new File(["hola"], "apunte.txt"));
    await waitFor(() => expect(value("Docs")).toEqual([{ hash: "a".repeat(64), name: "apunte.txt", size: 4 }]));
    await user.click(screen.getByRole("button", { name: "Quitar apunte.txt" }));
    await waitFor(() => expect(value("Docs")).toBeUndefined());
  });
});
