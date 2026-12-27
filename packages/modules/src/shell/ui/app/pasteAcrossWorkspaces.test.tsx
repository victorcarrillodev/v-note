// Spec 018, T-027 y T-028: pegar bloques en el mismo espacio y en otro, con el editor, los almacenes y el registro reales.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { NodeSelection } from "prosemirror-state";
import { BlockNoteEditor } from "@blocknote/core";
import { FakeClock } from "@vnote/shared";
import { ToastProvider } from "@vnote/shared/feedback";
import { DatabaseService, MemoryAssetStore } from "@vnote/modules/content";
import { PageEditor, WorkspaceController } from "@vnote/modules/editor/ui";
import { MemoryPreferences, ThemeProvider } from "@vnote/modules/settings/ui";
import { WorkspaceManager, type Workspace } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { createI18n } from "../../i18n";
import { PageArea } from "./PageArea";
import { AppServicesProvider, type AppServices } from "./services";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;
Range.prototype.getClientRects ??= () => [] as never;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
document.elementFromPoint ??= () => null;
URL.createObjectURL ??= () => "blob:prueba";
globalThis.ClipboardEvent ??= class extends Event {
  readonly clipboardData: DataTransfer | null;
  constructor(type: string, init: ClipboardEventInit = {}) { super(type, init); this.clipboardData = init.clipboardData ?? null; }
} as never;

type Json = { id: string; type: string; props: Record<string, unknown>; content?: unknown };
type Editor = BlockNoteEditor & { document: Json[] };
const must = <T,>(r: { ok: boolean; value?: T; error?: unknown }): T => { if (!r.ok) throw new Error(JSON.stringify(r.error)); return r.value as T; };
class Clipboard {
  private data = new Map<string, string>();
  files: File[] = [];
  items: unknown[] = [];
  get types() { return [...this.data.keys()]; }
  setData(type: string, value: string) { this.data.set(type, value); }
  getData(type: string) { return this.data.get(type) ?? ""; }
  clearData() { this.data.clear(); }
}

const clock = new FakeClock(1_000);
let workspaces: WorkspaceManager, storage: MemoryWorkspaceStorage, assets: Map<string, MemoryAssetStore>, services: AppServices;
let a: Workspace, b: Workspace, databaseId: string, url: string;
const assetsFor = (location: string) => assets.get(location) ?? (assets.set(location, new MemoryAssetStore()), assets.get(location)!);

beforeEach(async () => {
  storage = new MemoryWorkspaceStorage();
  // Como los almacenes reales (`QueuedSqlStore`): el guardado de la página que se cierra no choca con la que se abre.
  const openRaw = storage.open.bind(storage);
  storage.open = async (location) => {
    const known = storage.stores.has(location), store = await openRaw(location);
    if (known) return store;
    const run = store.transaction.bind(store);
    let tail: Promise<unknown> = Promise.resolve();
    store.transaction = (fn) => { const r = tail.then(() => run(fn)); tail = r.catch(() => {}); return r; };
    return store;
  };
  assets = new Map();
  workspaces = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
  services = { workspaces, clock, exporter: { assetsFor, runtime: {} as never } };
  a = must(await workspaces.create({ name: "A" }));
  b = must(await workspaces.create({ name: "B" }));
  const dbs = new DatabaseService(must(await workspaces.open(a.id)).store, clock);
  databaseId = must(await dbs.createDatabase({ name: "Libros" })).id;
  must(await dbs.addRow(databaseId, { title: "Rayuela", values: {} }));
  url = `asset:${(await assetsFor(a.location).put(new TextEncoder().encode("foto"))).hash}`;
});

async function openPage(ws: Workspace): Promise<Editor> {
  cleanup();
  const created = vi.spyOn(BlockNoteEditor, "create");
  const controller = new WorkspaceController(must(await workspaces.open(ws.id)).store, clock);
  await controller.select(must(await controller.createPage(null, "Notas")).id);
  render(
    <I18nextProvider i18n={await createI18n()}><ThemeProvider preferences={new MemoryPreferences()}><AppServicesProvider services={services}><ToastProvider>
      <PageArea controller={controller} workspace={ws} renderPageBody={(id, c) => <PageEditor controller={c} pageId={id} assets={assetsFor(ws.location)} />} />
    </ToastProvider></AppServicesProvider></ThemeProvider></I18nextProvider>,
  );
  await waitFor(() => expect(document.querySelector(".bn-editor")).not.toBeNull(), { timeout: 8000 });
  const editor = created.mock.results.at(-1)!.value as Editor;
  created.mockRestore();
  return editor;
}
const fire = (e: Editor, type: "copy" | "paste", data: Clipboard) => act(async () => { e.prosemirrorView!.dom.dispatchEvent(new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data as never })); });
/** Copia, uno por uno, los bloques dados desde una página de A. */
async function copyFromA(block: unknown): Promise<Clipboard> {
  const e = await openPage(a);
  await act(async () => { e.replaceBlocks(e.document, [block as never, { type: "paragraph" }]); });
  await act(async () => { const v = e.prosemirrorView!; v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, 1))); });
  const data = new Clipboard();
  await fire(e, "copy", data);
  expect(data.getData("blocknote/html")).not.toBe("");
  return data;
}
async function pasteIn(ws: Workspace, data: Clipboard, type: string): Promise<Json> {
  const e = await openPage(ws);
  await fire(e, "paste", data);
  await waitFor(() => expect(e.document.some((x) => x.type === type)).toBe(true));
  return e.document.find((x) => x.type === type)!;
}
const notices = () => [...document.querySelectorAll("[data-toast-viewport] [role=status]")].map((n) => n.textContent ?? "").join("|");

describe("vista de base de datos (RF-26)", () => {
  const view = () => ({ type: "databaseView", props: { databaseId, viewId: "" } });
  it("en el mismo espacio enlaza a la misma base", async () => {
    expect((await pasteIn(a, await copyFromA(view()), "databaseView")).props.databaseId).toBe(databaseId);
  });
  it("en otro espacio duplica la base con sus filas y el origen queda igual", async () => {
    const pasted = await pasteIn(b, await copyFromA(view()), "databaseView");
    const id = String(pasted.props.databaseId);
    expect(id).not.toBe(databaseId);
    const rowsIn = async (ws: Workspace, db: string) => (await new DatabaseService(must(await workspaces.open(ws.id)).store, clock).getRows(db)).map((r) => r.title);
    expect(await rowsIn(b, id)).toEqual(["Rayuela"]);
    expect(await rowsIn(a, databaseId)).toEqual(["Rayuela"]);
    expect(notices()).toBe("");
  });
  it("si una relación apunta a una base que no se copia, avisa qué propiedades quedaron fijas (RF-23)", async () => {
    const dbs = new DatabaseService(must(await workspaces.open(a.id)).store, clock);
    const other = must(await dbs.createDatabase({ name: "Autores" })).id;
    must(await dbs.addRelation(databaseId, { name: "Autor", targetDatabaseId: other, pairedName: "Obras" }));
    await pasteIn(b, await copyFromA(view()), "databaseView");
    await waitFor(() => expect(notices()).toMatch(/valor fijo.*Autor/));
  });
});

describe("adjuntos y menciones (RF-27)", () => {
  it("la imagen se copia al almacén del destino", async () => {
    const pasted = await pasteIn(b, await copyFromA({ type: "image", props: { url, name: "foto.png" } }), "image");
    expect(pasted.props.url).toBe(url);
    expect(new TextDecoder().decode((await assetsFor(b.location).get(url.slice(6)))!)).toBe("foto");
  });
  it("una mención a una página que no existe en el destino se ve rota, sin avisos", async () => {
    await pasteIn(b, await copyFromA({ type: "quote", content: [{ type: "mention", props: { pageId: "solo-en-a", title: "Física" } }] }), "quote");
    await waitFor(() => expect(document.querySelector('[data-mention="solo-en-a"]')?.getAttribute("data-state")).toBe("missing"));
    expect(notices()).toBe("");
  });
});

describe("el origen abre, pero ya no tiene todo (RF-23)", () => {
  const lost = { image: { type: "image", props: { url: `asset:${"b".repeat(64)}`, name: "foto.png" } }, databaseView: { type: "databaseView", props: { databaseId: "base-borrada", viewId: "" } } };
  it.each(Object.entries(lost))("%s: el bloque se pega y se avisa que falta algo", async (type, block) => {
    const props = (await pasteIn(b, await copyFromA(block), type)).props;
    expect(props).toMatchObject(type === "image" ? { name: "foto.png" } : {});
    await waitFor(() => expect(notices()).toContain("ya no existen en el espacio de origen"));
  });
});

describe("origen que no se puede abrir (RF-23)", () => {
  // Ningún aviso puede mostrar identificadores, huellas de archivos, rutas ni el mensaje interno del error.
  afterEach(() => {
    const text = notices();
    for (const secret of [a.id, a.location, b.id, b.location, databaseId, url.slice(6), "locked", "etc"]) expect(text).not.toContain(secret);
  });
  it("borrado: los bloques se pegan y se avisa de lo que no se trajo", async () => {
    const data = await copyFromA({ type: "image", props: { url, name: "foto.png" } });
    must(await workspaces.delete(a.id, { typedName: "A" }));
    expect((await pasteIn(b, data, "image")).props.name).toBe("foto.png");
    await waitFor(() => expect(notices()).toContain("no se pudieron traer"));
  });
  it("en uso o bloqueado (el almacén lanza): lo mismo", async () => {
    const data = await copyFromA({ type: "image", props: { url, name: "foto.png" } });
    await workspaces.closeWorkspace(a.id);
    const open = storage.open.bind(storage);
    storage.open = (location) => (location === a.location ? Promise.reject(new Error("database is locked")) : open(location));
    await pasteIn(b, data, "image");
    await waitFor(() => expect(notices()).toContain("no se pudieron traer"));
  });
  it("un espacio de origen inventado en el portapapeles no abre nada", async () => {
    const data = await copyFromA({ type: "image", props: { url, name: "foto.png" } });
    data.setData("blocknote/html", data.getData("blocknote/html").replace(a.id, "../../etc"));
    const before = storage.opened;
    await pasteIn(b, data, "image");
    await waitFor(() => expect(notices()).toContain("no se pudieron traer"));
    expect(storage.opened).toBe(before);
    expect(await assetsFor(b.location).has(url.slice(6))).toBe(false);
  });
});
