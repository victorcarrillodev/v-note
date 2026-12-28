import { describe, it, expect, beforeEach } from "vitest";
import * as Y from "yjs";
import { FakeClock } from "@vnote/shared";
import { createNodeSqliteStore } from "../../db/application/testSupport/nodeSqliteStore";
import { migrate } from "../../db/domain/migrate";
import { migrations } from "../../db/domain/migrations";
import { PageService } from "../../pages/domain/pageService";
import { DocStore } from "../domain/docStore";
import { DocSession } from "./docSession";
import { fromYjs } from "../../blocks/domain/fromYjs";
import { toYjs } from "../../blocks/domain/toYjs";
import { defaultProps, inlineToText } from "../../blocks/domain/types";
import type { SqlStore } from "../../db/ports/sqlStore";

function para(id: string, text: string) {
  return { id, type: "paragraph", props: defaultProps("paragraph"), content: [{ type: "text" as const, text, styles: {} }], children: [] };
}

describe("DocSession.reloadFromRemote (Spec 018 §8 RF-105)", () => {
  let db: SqlStore;
  let clock: FakeClock;
  let svc: PageService;
  let docs: DocStore;
  let pageId: string;

  beforeEach(async () => {
    db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    clock = new FakeClock(100);
    svc = new PageService(db, clock);
    docs = new DocStore(db, clock);
    const p = await svc.createWithBlocks({ title: "Nota" }, [para("b1", "Texto base")]);
    if (!p.ok) throw new Error(p.error.message);
    pageId = p.value.id;
  });

  it("actualiza el Y.Doc en caliente con origin='remote' cuando SQLite cambió y no hay ediciones locales pendientes", async () => {
    const s = await DocSession.open(svc, docs, pageId, { debounceMs: 500 });
    const origins: unknown[] = [];
    s.doc.on("update", (_u: Uint8Array, origin: unknown) => origins.push(origin));

    // Simula que la sincronización escribió un nuevo contenido en SQLite.
    const nextDoc = new Y.Doc();
    toYjs([para("b1", "Texto desde otro equipo")], nextDoc.getXmlFragment("doc"));
    await db.exec("DELETE FROM page_docs WHERE page_id = ?", [pageId]);
    await docs.appendUpdate(pageId, Y.encodeStateAsUpdate(nextDoc));

    expect(await s.reloadFromRemote()).toBe(true);
    expect(origins).toEqual(["remote"]);
    expect(s.hasPendingChanges()).toBe(false);
    expect(fromYjs(s.doc.getXmlFragment("doc")).map((b) => inlineToText(b.content as never))).toEqual([
      "Texto desde otro equipo",
    ]);
    // Segunda llamada idempotente: no vuelve a tocar el documento.
    expect(await s.reloadFromRemote()).toBe(false);
    await s.dispose();
  });

  it("no sobrescribe si existen cambios locales sin guardar", async () => {
    const s = await DocSession.open(svc, docs, pageId, { debounceMs: 60_000 });
    s.doc.transact(() => {
      const frag = s.doc.getXmlFragment("doc");
      frag.delete(0, frag.length);
      toYjs([para("b1", "Escribiendo ahora")], frag);
    });
    expect(s.hasPendingChanges()).toBe(true);

    const nextDoc = new Y.Doc();
    toYjs([para("b1", "Remoto viejo")], nextDoc.getXmlFragment("doc"));
    await db.exec("DELETE FROM page_docs WHERE page_id = ?", [pageId]);
    await docs.appendUpdate(pageId, Y.encodeStateAsUpdate(nextDoc));

    expect(await s.reloadFromRemote()).toBe(false);
    expect(fromYjs(s.doc.getXmlFragment("doc")).map((b) => inlineToText(b.content as never))).toEqual([
      "Escribiendo ahora",
    ]);
    await s.dispose();
  });
});
