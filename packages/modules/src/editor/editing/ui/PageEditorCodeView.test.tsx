// Spec 018 §4 (RF-45, RF-53, RF-60): la vista de archivo completo dentro de una página real, guardada en la base.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { FakeClock } from "@vnote/shared";
import type { Command } from "prosemirror-state";
import { undo } from "prosemirror-history";
import { fromYjs, groupCodeFiles, loadCodeDraft, PageService, type Block } from "@vnote/modules/content";
import { appendTextUpdate, para, updateFor } from "@vnote/modules/content/testing/builders";
import { ThemeProvider, MemoryPreferences } from "@vnote/modules/settings/ui";
import { ToastProvider } from "@vnote/shared/feedback";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { makeController } from "../../session/ui/testSupport/withController";
import { WorkspaceController } from "../../session/ui/controller";
import { splitFragmentAtCursor } from "./code/fileCommands";
import type { FileEditor } from "./code/fileEditor";
import { PageEditor } from "./PageEditor";

let engine: FileEditor;
vi.mock("./code/fileEditor", async (original) => {
  const real = await original<typeof import("./code/fileEditor")>();
  return { ...real, createFileEditor: (...args: Parameters<typeof real.createFileEditor>) => (engine = real.createFileEditor(...args)) };
});
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as never;
const rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
Range.prototype.getClientRects = () => [rect] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => rect;
Element.prototype.getClientRects = () => [rect] as unknown as DOMRectList;
document.elementsFromPoint ??= () => [];

const code = (text: string) => para(text, "codeBlock", { props: { language: "python", file: "main.py", hidden: false } });

async function mount() {
  const { controller, db } = await makeController();
  const service = new PageService(db, new FakeClock(1_000));
  const [one, two] = [await controller.createPage(null, "Uno"), await controller.createPage(null, "Dos")];
  if (!one.ok || !two.ok) throw new Error("sin páginas");
  const id = one.value.id;
  await service.saveUpdate(id, updateFor([code("x = 1"), para("texto"), code("print(x)")]));
  let go!: (id: string) => void;
  function App({ controller }: { controller: WorkspaceController }) {
    const [pageId, setPageId] = useState(id);
    go = setPageId;
    return <PageEditor controller={controller} pageId={pageId} />;
  }
  const launch = (controller: WorkspaceController) => renderWithI18n(<ThemeProvider preferences={new MemoryPreferences()}><ToastProvider><App controller={controller} /></ToastProvider></ThemeProvider>);
  await launch(controller);
  /** La app murió y se vuelve a abrir sobre la misma base: lo montado antes se queda sin desmontar, que es lo que pasa al recargar. */
  const relaunch = async () => {
    const next = new WorkspaceController(db, new FakeClock(2_000));
    await next.refresh();
    const { container } = await launch(next);
    await waitFor(() => expect(container.querySelector("[data-code-open]")).not.toBeNull());
    await pause(50);
    return next;
  };
  const pageBlocks = async (pageId: string): Promise<Block[]> => {
    const s = await controller.openDocument(pageId);
    const blocks = fromYjs(s.doc.getXmlFragment("doc"));
    await s.dispose();
    return blocks;
  };
  const saved = async (pageId = id) =>
    (await pageBlocks(pageId)).filter((b) => b.type === "codeBlock").map((b) => (b.content as { text: string }[]).map((c) => c.text).join(""));
  /** Otro equipo escribe al final del primer fragmento y llega por sincronización. */
  const remoteEdit = async (extra: string) => {
    const s = await controller.openDocument(id);
    await service.saveUpdate(id, appendTextUpdate(s.doc, extra));
    await s.dispose();
    await controller.notifyRemoteChanges([id]);
  };
  const user = userEvent.setup();
  await user.click((await screen.findAllByRole("button", { name: "Abrir archivo completo" }))[1]!);
  await screen.findByRole("dialog", { name: "Archivo completo: main.py" });
  return { controller, service, id, two: two.value.id, pageBlocks, relaunch, draft: () => controller.codeDraft(id), user, saved, remoteEdit, go:(to: "uno" | "dos") => act(async () => go(to === "uno" ? id : two.value.id)) };
}
const pause = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const run = (command: Command) => act(async () => { engine.run(command); });
const write = (text: string) => act(async () => { engine.view.dispatch(engine.view.state.tr.insertText(text)); });
afterEach(() => { vi.restoreAllMocks(); });

it("se abre desde el botón, guarda al cerrar y devuelve el foco a ese botón", async () => {
  const { user, saved } = await mount();
  await write("# ");
  await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
  await waitFor(() => expect(document.querySelectorAll("[data-code-open]")[1]).toHaveFocus());
  await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
});

it("al unir el bloque de origen, el foco vuelve al editor de la página", async () => {
  const { user, saved } = await mount();
  await user.click(screen.getByRole("button", { name: "Más opciones del archivo" }));
  await user.click(await screen.findByRole("menuitem", { name: /Unir con el anterior/ }));
  await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
  await waitFor(() => expect(document.querySelector(".bn-editor")).toHaveFocus());
  await waitFor(async () => expect(await saved()).toEqual(["x = 1\nprint(x)"]));
});

it("cambiar de página sin cerrar guarda lo escrito y no la vuelve a abrir al regresar", async () => {
  const { saved, go } = await mount();
  await write("# ");
  await go("dos");
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
  await go("uno");
  await screen.findAllByRole("button", { name: "Abrir archivo completo" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

describe("borrador de lo que aún no se aplica (RF-53)", () => {
  it("recargar o cerrar la ventana guarda el borrador en ese momento, sin tocar la página, y al volver se aplica una sola vez", async () => {
    const { saved, draft, relaunch } = await mount();
    await write("# ");
    await run(splitFragmentAtCursor);
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    expect(await draft()).not.toBeNull();
    expect(await saved()).toEqual(["x = 1", "print(x)"]);
    await relaunch();
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# ", "print(x)"]));
    expect(await draft()).toBeNull();
    await relaunch();
    expect(await saved()).toEqual(["x = 1", "# ", "print(x)"]);
  });

  it("un cierre inesperado, sin ningún aviso, tampoco pierde lo escrito", async () => {
    const { saved, draft, relaunch } = await mount();
    await write("# ");
    await waitFor(async () => expect(await draft()).not.toBeNull());
    await relaunch();
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
  });

  it("cerrar bien lo borra: ni un guardado con pausa lo vuelve a escribir ni al volver se duplica lo dividido", async () => {
    const { user, saved, draft, relaunch } = await mount();
    await write("# ");
    await waitFor(async () => expect(await draft()).not.toBeNull());
    await run(splitFragmentAtCursor);
    await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# ", "print(x)"]));
    await pause(400);
    expect(await draft()).toBeNull();
    await relaunch();
    expect(await saved()).toEqual(["x = 1", "# ", "print(x)"]);
  });

  it("si la app muere antes de guardar lo aplicado al cerrar, el borrador sigue ahí", async () => {
    const { user, saved, relaunch } = await mount();
    const failing =vi.spyOn(PageService.prototype, "saveUpdate").mockImplementation(() => new Promise(() => {}));
    await write("# ");
    await run(splitFragmentAtCursor);
    await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
    failing.mockRestore();
    await relaunch();
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# ", "print(x)"]));
  });

  it("deshacer todo en la vista lo borra", async () => {
    const { draft } = await mount();
    await write("# ");
    await waitFor(async () => expect(await draft()).not.toBeNull());
    await run(undo);
    await waitFor(async () => expect(await draft()).toBeNull());
  });

  it("con la página bloqueada se conserva, y se aplica al desbloquearla", async () => {
    const { controller, id, saved, draft, relaunch } = await mount();
    await write("# ");
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    await act(async () => { await controller.setPageProps(id, { locked: true }); });
    const next = await relaunch();
    expect(await saved()).toEqual(["x = 1", "print(x)"]);
    expect(await draft()).not.toBeNull();
    await act(async () => { await next.setPageProps(id, { locked: false }); });
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
    expect(await draft()).toBeNull();
  });

  it("si falla el guardado al cerrar y se reabre la vista, el reintento no borra el borrador nuevo", async () => {
    const { user, draft, controller, id } = await mount();
    await write("# ");
    await waitFor(async () => expect(await draft()).not.toBeNull());
    vi.spyOn(PageService.prototype, "saveUpdate").mockResolvedValueOnce({ ok: false, error: { code: "STORAGE", message: "disco ocupado" } } as never);
    await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
    await user.click((await screen.findAllByRole("button", { name: "Abrir archivo completo" }))[1]!);
    await screen.findByRole("dialog");
    await write("NUEVO ");
    const stored = async () => JSON.stringify(await loadCodeDraft(controller.store, id));
    await waitFor(async () => expect(await stored()).toContain("NUEVO"));
    await pause(2300); // el guardado se reintenta a los 2 s
    expect(await stored()).toContain("NUEVO");
  });

  it("si la página se bloquea con la vista abierta, lo escrito sigue a la vista, cerrar no la toca y al desbloquear se aplica una sola vez", async () => {
    const { controller, id, user, saved, draft } = await mount();
    const lock = (locked: boolean) => act(async () => { await controller.setPageProps(id, { locked }); });
    await write("# ");
    await lock(true);
    await waitFor(() => expect(engine.view.editable).toBe(false));
    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
    expect(engine.view.dom).toHaveTextContent("# print(x)");
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    await pause(400);
    expect(await saved()).toEqual(["x = 1", "print(x)"]);
    expect(await draft()).not.toBeNull();

    await user.click((await screen.findAllByRole("button", { name: "Abrir archivo completo" }))[1]!);
    await screen.findByRole("dialog");
    await pause(400); // la vista de solo lectura no debe llevarse el borrador
    expect(await draft()).not.toBeNull();
    await lock(false);
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
    expect(await draft()).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
    await pause(400);
    expect(await saved()).toEqual(["x = 1", "# print(x)"]);
  });

  it("cada página conserva su propio borrador: abrir una no aplica ni borra el de la otra", async () => {
    const { controller, service, two, pageBlocks, saved, relaunch, go } = await mount();
    await service.saveUpdate(two, updateFor([code("otra = 1")]));
    const opened = groupCodeFiles(await pageBlocks(two)).get("main.py")!;
    await controller.saveCodeDraft(two, [{ opened, fragments: [{ id: opened.parts[0]!.id, text: "otra = 2" }] }]);
    await write("# ");
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    const next = await relaunch();
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
    expect(await saved(two)).toEqual(["otra = 1"]);
    expect(await next.codeDraft(two)).not.toBeNull();
    await go("dos");
    await waitFor(async () => expect(await saved(two)).toEqual(["otra = 2"]));
    expect(await next.codeDraft(two)).toBeNull();
    expect(await saved()).toEqual(["x = 1", "# print(x)"]);
  });

  it("guardar el borrador no cuenta como un cambio de la página", async () => {
    const { controller, id, draft } = await mount();
    const updatedAt = async () => (await controller.store.query<{ updated_at: number }>("SELECT updated_at FROM pages WHERE id = ?", [id]))[0]!.updated_at;
    const before = await updatedAt();
    await write("# ");
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    expect(await draft()).not.toBeNull();
    expect(await updatedAt()).toBe(before);
  });

  it("lo que cambió fuera mientras tanto se respeta", async () => {
    const { saved, relaunch, remoteEdit } = await mount();
    await write("# ");
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    await act(async () => remoteEdit(" + 1"));
    await relaunch();
    await waitFor(async () => expect(await saved()).toEqual(["x = 1 + 1", "# print(x)"]));
  });

  it("cambiar de página mientras se recarga por una sincronización no pierde lo escrito", async () => {
    const { controller, id, saved, go } = await mount();
    vi.spyOn(controller, "openDocument").mockReturnValueOnce(new Promise(() => {})); // la recarga aún no termina
    await act(async () => controller.notifyRemoteChanges([id]));
    await write("# ");
    await go("dos");
    expect(await saved()).toEqual(["x = 1", "print(x)"]);
    await go("uno");
    await waitFor(async () => expect(await saved()).toEqual(["x = 1", "# print(x)"]));
  });
});

it("una sincronización recarga la página, pero la vista sigue abierta con lo escrito y avisa", async () => {
  const { user, saved, remoteEdit } = await mount();
  await write("# ");
  await act(async () => remoteEdit(" + 1"));
  expect(await screen.findByText("La página cambió mientras editabas")).toBeInTheDocument();
  expect(engine.view.dom).toHaveTextContent("# print(x)");
  await user.click(screen.getByRole("button", { name: "Cerrar y aplicar los cambios" }));
  await waitFor(async () => expect(await saved()).toEqual(["x = 1 + 1", "# print(x)"]));
});
