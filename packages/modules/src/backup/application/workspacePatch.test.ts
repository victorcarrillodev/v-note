import { describe, it, expect } from "vitest";
import { FakeClock } from "@vnote/shared";
import {
  DatabaseService,
  DocStore,
  MemoryAssetStore,
  PageService,
  PagesRepo,
  SearchIndex,
  fromYjs,
} from "@vnote/modules/content";
import { appendTextUpdate, para, updateFor } from "@vnote/modules/content/testing/builders";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { TagService } from "@vnote/modules/tags";
import { loadWorkspaceWords, saveWorkspaceWords } from "@vnote/modules/spellcheck";
import { serializeWorkspace } from "../domain/serialize";
import { applyWorkspacePatch, saveConflictCopyPage } from "./workspacePatch";

async function makeWs(name = "Estudio") {
  const clock = new FakeClock(Date.UTC(2026, 11, 8, 12, 0));
  const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  const created = await mgr.create({ name });
  if (!created.ok) throw new Error("create");
  const opened = await mgr.open(created.value.id);
  if (!opened.ok) throw new Error("open");
  const assets = new MemoryAssetStore();
  return { clock, mgr, ws: created.value, store: opened.value.store, assets };
}

describe("applyWorkspacePatch (sincronización incremental sobre SQLite)", () => {
  it("aplica páginas nuevas, subpáginas, ediciones de bloques, etiquetas y adjuntos sin romper filas de bases de datos ni visitas", async () => {
    const pcA = await makeWs();
    const pcB = await makeWs();

    // Estado inicial común: una base de datos con una fila (página fila1)
    const dbsA = new DatabaseService(pcA.store, pcA.clock);
    const dbCreated = await dbsA.createDatabase({ name: "Tareas" });
    if (!dbCreated.ok) throw new Error("db");
    const rowCreated = await dbsA.addRow(dbCreated.value.id, { title: "Fila 1" });
    if (!rowCreated.ok) throw new Error("row");
    const svcA = new PageService(pcA.store, pcA.clock);
    await svcA.saveUpdate(rowCreated.value.pageId, updateFor([para("texto inicial")]));

    // Replicamos el estado base inicial a PC B
    const snap0 = await serializeWorkspace({ store: pcA.store, assets: pcA.assets }, { id: pcA.ws.id, name: pcA.ws.name });
    const r0 = await applyWorkspacePatch({ store: pcB.store, assets: pcB.assets }, { put: snap0.files, remove: [] });
    expect(r0.ok).toBe(true);

    // En PC B la persona visitó Fila 1 (page_visits no debe perderse cuando llegue un parche de esa página)
    await new SearchIndex(pcB.store, pcB.clock).recordVisit(rowCreated.value.pageId);

    // Ahora en PC A: se edita el texto de Fila 1, se crea una página raíz con una subpágina, una etiqueta y un adjunto
    pcA.clock.advance(10_000);
    await svcA.rename(rowCreated.value.pageId, "Fila 1 Editada");
    const docRow = await new DocStore(pcA.store, pcA.clock).load(rowCreated.value.pageId);
    if (!docRow.ok) throw new Error("docRow");
    await svcA.saveUpdate(rowCreated.value.pageId, appendTextUpdate(docRow.value, " + editado desde PC A"));
    const root = await svcA.create({ title: "Redes" });
    if (!root.ok) throw new Error("root");
    const sub = await svcA.create({ title: "Modelo OSI", parentId: root.value.id });
    if (!sub.ok) throw new Error("sub");
    await svcA.saveUpdate(sub.value.id, updateFor([para("Siete capas")]));

    const tagsA = new TagService(pcA.store, pcA.clock);
    const tag = await tagsA.create({ name: "examen", color: "blue" });
    if (!tag.ok) throw new Error("tag");
    await tagsA.assign(sub.value.id, tag.value.id);

    const { hash } = await pcA.assets.put(new TextEncoder().encode("contenido-binario-pdf"));

    // Calculamos únicamente los archivos que cambiaron en PC A
    const snap1 = await serializeWorkspace({ store: pcA.store, assets: pcA.assets }, { id: pcA.ws.id, name: pcA.ws.name });
    const changed = new Map<string, Uint8Array>();
    for (const [k, v] of snap1.files) {
      if (k.endsWith(".md") || k === "workspace.json" || k === "trash.json") continue;
      const prev = snap0.files.get(k);
      if (!prev || Buffer.compare(Buffer.from(prev), Buffer.from(v)) !== 0) {
        changed.set(k, v);
      }
    }

    const r1 = await applyWorkspacePatch({ store: pcB.store, assets: pcB.assets }, { put: changed, remove: [] });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.value.updatedPageIds.sort()).toEqual([root.value.id, rowCreated.value.pageId, sub.value.id].sort());

    // Verificaciones en PC B:
    // 1. La fila sigue perteneciendo a la base de datos (ON CONFLICT DO UPDATE no disparó ON DELETE CASCADE) y conserva su visita
    const rowsB = await new DatabaseService(pcB.store, pcB.clock).getRows(dbCreated.value.id);
    expect(rowsB.map((r) => r.pageId)).toEqual([rowCreated.value.pageId]);
    const recentsB = await new SearchIndex(pcB.store, pcB.clock).recent();
    expect(recentsB.map((r) => r.pageId)).toContain(rowCreated.value.pageId);

    // 2. El texto editado de Fila 1 y la jerarquía Redes -> Modelo OSI están en PC B y en el índice FTS5
    const docFila1 = await new DocStore(pcB.store, pcB.clock).load(rowCreated.value.pageId);
    expect(docFila1.ok && fromYjs(docFila1.value.getXmlFragment("doc"))[0]?.content).toEqual([{ type: "text", text: "texto inicial + editado desde PC A", styles: {} }]);
    const treeB = await new PagesRepo(pcB.store, pcB.clock).tree();
    const redesNode = treeB.find((n) => n.page.id === root.value.id);
    expect(redesNode?.children.map((c) => c.page.title)).toEqual(["Modelo OSI"]);
    const hits = await new SearchIndex(pcB.store, pcB.clock).search({ query: "Siete capas" });
    expect(hits.map((h) => h.pageId)).toEqual([sub.value.id]);

    // 3. Etiqueta y adjunto presentes en PC B
    expect(await pcB.assets.get(hash)).toEqual(new TextEncoder().encode("contenido-binario-pdf"));
    expect(await new TagService(pcB.store, pcB.clock).pagesWithAll([tag.value.id])).toEqual([sub.value.id]);
  });

  it("elimina páginas purgadas y etiquetas borradas cuando vienen en remove", async () => {
    const pc = await makeWs();
    const svc = new PageService(pc.store, pc.clock);
    const p1 = await svc.create({ title: "Temporal" });
    const p2 = await svc.create({ title: "Permanente" });
    if (!p1.ok || !p2.ok) throw new Error("pages");
    const tags = new TagService(pc.store, pc.clock);
    const t = await tags.create({ name: "vieja", color: "red" });
    if (!t.ok) throw new Error("tag");
    await tags.assign(p2.value.id, t.value.id);

    const r = await applyWorkspacePatch(
      { store: pc.store, assets: pc.assets },
      { put: new Map(), remove: [`data/${p1.value.id}.json`, "tags.json"] },
    );
    expect(r.ok).toBe(true);
    expect((await new PagesRepo(pc.store, pc.clock).tree()).map((n) => n.page.id)).toEqual([p2.value.id]);
    expect(await tags.list()).toEqual([]);
  });

  it("un diccionario vacío se acepta sin borrar las palabras de aquí (spec 018)", async () => {
    const pc = await makeWs();
    const put = new Map([["dictionary.txt", new Uint8Array()]]);
    const apply = () => applyWorkspacePatch({ store: pc.store, assets: pc.assets }, { put, remove: [] });
    expect((await apply()).ok).toBe(true);
    expect(await loadWorkspaceWords(pc.store)).toEqual([]);
    await saveWorkspaceWords(pc.store, ["kernel"]);
    expect((await apply()).ok).toBe(true);
    expect(await loadWorkspaceWords(pc.store)).toEqual(["kernel"]);
  });

  it("saveConflictCopyPage crea una página hermana «(conflicto ...)» con todo el contenido desplazado sin perder texto", async () => {
    const pc = await makeWs();
    const svc = new PageService(pc.store, pc.clock);
    const p = await svc.create({ title: "Arquitectura" });
    if (!p.ok) throw new Error("page");
    await svc.saveUpdate(p.value.id, updateFor([para("Versión escrita sin red en esta PC")]));

    const snap = await serializeWorkspace({ store: pc.store, assets: pc.assets }, { id: pc.ws.id, name: pc.ws.name });
    const pageBytes = snap.files.get(`data/${p.value.id}.json`)!;

    const copy = await saveConflictCopyPage(pc.store, pageBytes, Date.UTC(2026, 11, 8, 18, 30));
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.value.id).not.toBe(p.value.id);
    expect(copy.value.title).toContain("Arquitectura (conflicto ");
    const tree = await new PagesRepo(pc.store, pc.clock).tree();
    expect(tree).toHaveLength(2);
    const copyDoc = await new DocStore(pc.store, pc.clock).load(copy.value.id);
    expect(copyDoc.ok && fromYjs(copyDoc.value.getXmlFragment("doc"))[0]?.content).toEqual([
      { type: "text", text: "Versión escrita sin red en esta PC", styles: {} },
    ]);
  });
});
