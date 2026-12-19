// T-047 (spec 015, RF-12, RF-14, RF-15): el controlador guarda versiones al editar y restaura sobre el documento guardado.
import { describe, expect, it, vi } from "vitest";
import { toYjs, fromYjs, blocksToPlainText, DocStore } from "@vnote/modules/content";
import { para } from "@vnote/modules/content/testing/builders";
import { makeController } from "./testSupport/withController";

const MIN = 60_000;

describe("versiones de página en el controlador", () => {
  it("editar guarda versiones; restaurar guarda el estado actual y deja el contenido de la versión", async () => {
    const { controller, db, clock } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const id = r.value.id;
    const session = await controller.openDocument(id);
    const write = async (text: string) => {
      session.doc.transact(() => { const f = session.doc.getXmlFragment("doc"); f.delete(0, f.length); toYjs([para(text)], f); });
      await session.flush();
    };
    await write("primera");
    clock.advance(10 * MIN);
    await write("segunda");
    await session.dispose();
    const versions = await controller.listVersions(id);
    expect(versions).toHaveLength(2);
    expect(await controller.versionPreview(versions[1]!.id)).toBe("primera");

    const reloaded = vi.fn();
    controller.onRemotePageUpdated(id, reloaded);
    expect((await controller.restoreVersion(id, versions[1]!.id)).ok).toBe(true);
    const doc = await new DocStore(db, clock).load(id);
    if (!doc.ok) throw new Error("x");
    expect(blocksToPlainText(fromYjs(doc.value.getXmlFragment("doc")))).toBe("primera");
    expect(await controller.listVersions(id)).toHaveLength(2); // «segunda» ya era la última versión: no se duplica
    expect(reloaded).toHaveBeenCalled(); // el editor abierto recarga
  });

  it("no restaura una página bloqueada", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const s = await controller.openDocument(r.value.id);
    s.doc.transact(() => toYjs([para("hola")], s.doc.getXmlFragment("doc")));
    await s.dispose();
    const [v] = await controller.listVersions(r.value.id);
    await controller.setPageProps(r.value.id, { locked: true });
    const res = await controller.restoreVersion(r.value.id, v!.id);
    expect(res.ok === false && res.error.code).toBe("LOCKED");
  });

  it("restaurar guarda antes las ediciones sin guardar del editor abierto", async () => {
    const { controller, clock } = await makeController();
    const r = await controller.createPage(null, "A");
    if (!r.ok) throw new Error("x");
    const id = r.value.id;
    const s = await controller.openDocument(id);
    const set = (text: string) => s.doc.transact(() => { const f = s.doc.getXmlFragment("doc"); f.delete(0, f.length); toYjs([para(text)], f); });
    set("primera");
    await s.flush();
    clock.advance(10 * MIN);
    set("sin guardar"); // sin flush: sigue pendiente en el editor
    const [v] = await controller.listVersions(id);
    expect((await controller.restoreVersion(id, v!.id)).ok).toBe(true);
    const [latest] = await controller.listVersions(id);
    expect(await controller.versionPreview(latest!.id)).toBe("sin guardar");
    await s.dispose();
  });
});
