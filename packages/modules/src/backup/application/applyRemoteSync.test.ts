import { describe, it, expect, beforeEach } from "vitest";
import { FakeClock, stableJson } from "@vnote/shared";
import {
  DocStore,
  MemoryAssetStore,
  PageService,
  PagesRepo,
  SearchIndex,
  fromYjs,
} from "@vnote/modules/content";
import { para, updateFor } from "@vnote/modules/content/testing/builders";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { serializeWorkspace } from "../domain/serialize";
import type { MergePlan } from "../domain/syncMerge";
import { PersonalDictionary, loadWorkspaceWords, saveWorkspaceWords } from "@vnote/modules/spellcheck";
import { MemoryPersonalStore } from "@vnote/modules/spellcheck/testing";
import { applyDeferredPage, applyRemoteSync } from "./applyRemoteSync";

const enc = new TextEncoder();

function emptyPlan(overrides: Partial<MergePlan> = {}): MergePlan {
  return {
    toApplyLocally: new Map(),
    toDeleteLocally: [],
    toUpload: new Map(),
    toRemoveRemotely: [],
    mergedTombstones: [],
    conflicts: [],
    warnings: [],
    ...overrides,
  };
}

function makeAssetsFor() {
  const map = new Map<string, MemoryAssetStore>();
  return (location: string) => {
    let store = map.get(location);
    if (!store) {
      store = new MemoryAssetStore();
      map.set(location, store);
    }
    return store;
  };
}

describe("applyRemoteSync (T-042 a T-046)", () => {
  let clock: FakeClock;
  let mgr: WorkspaceManager;
  let assetsFor: (location: string) => MemoryAssetStore;

  beforeEach(() => {
    clock = new FakeClock(10_000);
    mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
    assetsFor = makeAssetsFor();
  });

  it("T-042: crea espacios nuevos conservando su id exacto y actualiza metadatos existentes sin duplicar", async () => {
    const existing = await mgr.create({ name: "Original", id: "ws-1" });
    if (!existing.ok) throw new Error("create ws-1");

    const appWsBytes = enc.encode(
      stableJson({
        version: 4,
        workspaces: [
          { id: "ws-1", name: "Renombrado Remoto", isCaptureDefault: false, color: "#2266aa" },
          { id: "ws-2", name: "Nuevo Remoto", isCaptureDefault: true, color: "#119955" },
        ],
      }),
    );

    const res = await applyRemoteSync(
      { workspaces: mgr, assetsFor },
      emptyPlan({ toApplyLocally: new Map([["app/workspaces.json", appWsBytes]]) }),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const listRes = await mgr.list();
    if (!listRes.ok) throw new Error("list");
    expect(listRes.value.map((w) => w.id).sort()).toEqual(["ws-1", "ws-2"]);
    const w1 = listRes.value.find((w) => w.id === "ws-1")!;
    const w2 = listRes.value.find((w) => w.id === "ws-2")!;
    expect(w1.name).toBe("Renombrado Remoto");
    expect(w1.color).toBe("#2266aa");
    expect(w2.name).toBe("Nuevo Remoto");
    expect(w2.isCaptureDefault).toBe(true);
    expect(res.value.appliedWorkspaces.sort()).toEqual(["ws-1", "ws-2"]);
  });

  it("T-043: aplica atómicamente páginas, bloques, bases, etiquetas, tareas, notas de adjuntos y assets en SQLite", async () => {
    // Construir un espacio origen rico y serializarlo
    const srcClock = new FakeClock(5_000);
    const srcMgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), srcClock);
    const srcAssetsFor = makeAssetsFor();
    const srcWs = await srcMgr.create({ name: "Estudio", id: "ws-study" });
    if (!srcWs.ok) throw new Error("src create");
    const srcOpen = await srcMgr.open("ws-study");
    if (!srcOpen.ok) throw new Error("src open");

    const pageSvc = new PageService(srcOpen.value.store, srcClock);
    const p1 = await pageSvc.create({ title: "Algoritmos" });
    if (!p1.ok) throw new Error("p1");
    await pageSvc.saveUpdate(p1.value.id, updateFor([para("Quicksort O(n log n)")]));

    const assetInfo = await srcAssetsFor(srcWs.value.location).put(enc.encode("pdf-bytes"));
    await srcOpen.value.store.exec(
      "INSERT INTO tags(id, name, color, created_at) VALUES ('t1', 'Sistemas', 'blue', 5000)",
    );
    await srcOpen.value.store.exec(
      "INSERT INTO page_tags(page_id, tag_id) VALUES (?, 't1')",
      [p1.value.id],
    );
    await srcOpen.value.store.exec(
      "INSERT INTO asset_notes(id, hash, page, x, y, w, h, text, created_at) VALUES ('n1', ?, 1, 0.1, 0.2, 0.3, 0.1, 'Revisar lema', 5000)",
      [assetInfo.hash],
    );

    const snap = await serializeWorkspace(
      { store: srcOpen.value.store, assets: srcAssetsFor(srcWs.value.location) },
      { id: "ws-study", name: "Estudio" },
    );

    const toApplyLocally = new Map<string, Uint8Array>();
    toApplyLocally.set(
      "app/workspaces.json",
      enc.encode(stableJson({ version: 4, workspaces: [{ id: "ws-study", name: "Estudio", isCaptureDefault: true }] })),
    );
    for (const [rel, bytes] of snap.files) {
      toApplyLocally.set(`workspaces/ws-study/${rel}`, bytes);
    }

    const res = await applyRemoteSync({ workspaces: mgr, assetsFor }, emptyPlan({ toApplyLocally }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.appliedPages).toBe(1);

    const opened = await mgr.open("ws-study");
    if (!opened.ok) throw new Error("open target");
    const repo = new PagesRepo(opened.value.store, clock);
    const loadedPage = await repo.get(p1.value.id);
    expect(loadedPage.ok).toBe(true);
    if (loadedPage.ok) expect(loadedPage.value?.title).toBe("Algoritmos");

    const docs = new DocStore(opened.value.store, clock);
    const blocks = fromYjs((await docs.loadIn(opened.value.store, p1.value.id)).getXmlFragment("doc"));
    expect(blocks).toHaveLength(1);

    const hits = await new SearchIndex(opened.value.store, clock).search({ query: "Quicksort" });
    expect(hits).toHaveLength(1);

    const tagRows = await opened.value.store.query<{ name: string }>("SELECT name FROM tags");
    expect(tagRows.map((t) => t.name)).toEqual(["Sistemas"]);

    const noteRows = await opened.value.store.query<{ text: string }>("SELECT text FROM asset_notes");
    expect(noteRows.map((n) => n.text)).toEqual(["Revisar lema"]);

    expect(await assetsFor(opened.value.workspace.location).has(assetInfo.hash)).toBe(true);
  });

  it("T-044: elimina páginas y espacios por lápida e informa activeWorkspaceDeleted", async () => {
    const w1 = await mgr.create({ name: "Uno", id: "ws-1" });
    const w2 = await mgr.create({ name: "Dos", id: "ws-2" });
    if (!w1.ok || !w2.ok) throw new Error("create");

    const open1 = await mgr.open("ws-1");
    if (!open1.ok) throw new Error("open1");
    const pageSvc = new PageService(open1.value.store, clock);
    const p1 = await pageSvc.create({ title: "Borrar" });
    const p2 = await pageSvc.create({ title: "Conservar" });
    if (!p1.ok || !p2.ok) throw new Error("pages");

    const res = await applyRemoteSync(
      { workspaces: mgr, assetsFor, activeWorkspaceId: "ws-2" },
      emptyPlan({
        toDeleteLocally: [
          `workspaces/ws-1/data/${p1.value.id}.json`,
          "workspaces/ws-2/workspace.json",
        ],
      }),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.deletedPages).toBe(1);
    expect(res.value.deletedWorkspaces).toEqual(["ws-2"]);
    expect(res.value.activeWorkspaceDeleted).toBe(true);

    const list = await mgr.list();
    if (!list.ok) throw new Error("list");
    expect(list.value.map((w) => w.id)).toEqual(["ws-1"]);

    const repo = new PagesRepo(open1.value.store, clock);
    const rDeleted = await repo.get(p1.value.id);
    expect(rDeleted.ok).toBe(false);
    const rKept = await repo.get(p2.value.id);
    expect(rKept.ok && rKept.value.title).toBe("Conservar");
  });

  it("T-045: respeta ActiveEditorGuard difiriendo páginas en edición activa y permitiendo aplicarlas luego", async () => {
    const w1 = await mgr.create({ name: "Uno", id: "ws-1" });
    if (!w1.ok) throw new Error("create");
    const open1 = await mgr.open("ws-1");
    if (!open1.ok) throw new Error("open1");
    const pageSvc = new PageService(open1.value.store, clock);
    const p1 = await pageSvc.create({ title: "Local en edición" });
    if (!p1.ok) throw new Error("p1");

    const remotePageBytes = enc.encode(
      stableJson({
        id: p1.value.id,
        parentId: null,
        position: p1.value.position,
        title: "Título Remoto Nuevo",
        icon: null,
        cover: null,
        kind: "note",
        favorite: false,
        createdAt: 1000,
        updatedAt: 20_000,
        deletedAt: null,
        deletedRootId: null,
        blocks: [{ id: "b1", type: "paragraph", props: {}, content: [{ type: "text", text: "remoto", styles: {} }], children: [] }],
      }),
    );

    const path = `workspaces/ws-1/data/${p1.value.id}.json`;
    const res = await applyRemoteSync(
      {
        workspaces: mgr,
        assetsFor,
        editorGuard: {
          isPageActivelyEdited: (wsId, pageId) => wsId === "ws-1" && pageId === p1.value.id,
          hasUnsavedEdits: () => true,
        },
      },
      emptyPlan({ toApplyLocally: new Map([[path, remotePageBytes]]) }),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.appliedPages).toBe(0);
    expect(res.value.deferredPages).toHaveLength(1);
    expect(res.value.deferredPages[0]?.hasUnsavedEdits).toBe(true);

    // No sobrescribió en SQLite mientras se editaba
    const repo = new PagesRepo(open1.value.store, clock);
    const before = await repo.get(p1.value.id);
    expect(before.ok && before.value?.title).toBe("Local en edición");

    // Al terminar edición, aplicar la página diferida
    const appliedLater = await applyDeferredPage({ workspaces: mgr, assetsFor }, res.value.deferredPages[0]!);
    expect(appliedLater.ok).toBe(true);
    const after = await repo.get(p1.value.id);
    expect(after.ok && after.value?.title).toBe("Título Remoto Nuevo");
  });

  it("T-046: aplica preferencias portables filtradas vía callback sin tocar claves locales", async () => {
    let appliedPrefs: Record<string, unknown> | null = null;
    const prefsBytes = enc.encode(
      stableJson({
        version: 2,
        entries: {
          theme: { value: "forest", updatedAt: 5000, deviceId: "dev-b" },
          lang: { value: "en", updatedAt: 5000, deviceId: "dev-b" },
          githubToken: { value: "SECRET_SHOULD_IGNORE", updatedAt: 9999, deviceId: "dev-b" },
        },
      }),
    );

    const res = await applyRemoteSync(
      {
        workspaces: mgr,
        assetsFor,
        onPreferencesApplied: (prefs) => {
          appliedPrefs = prefs;
        },
      },
      emptyPlan({ toApplyLocally: new Map([["app/preferences.json", prefsBytes]]) }),
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.preferencesApplied).toBe(true);
    expect(appliedPrefs).toEqual({ theme: "forest", lang: "en" });
  });

  it("T-21: aplica el diccionario personal remoto vía callback", async () => {
    let applied: string[] | null = null;
    const res = await applyRemoteSync(
      { workspaces: mgr, assetsFor, onPersonalDictionaryApplied: (w) => { applied = w; } },
      emptyPlan({ toApplyLocally: new Map([["app/personal-dictionary.txt", enc.encode("beta\nalfa\n")]]) }),
    );
    expect(res.ok).toBe(true);
    expect(applied).toEqual(["alfa", "beta"]);
  });

  it("T-21: sin diccionario en el plan no llama al callback", async () => {
    let called = false;
    await applyRemoteSync({ workspaces: mgr, assetsFor, onPersonalDictionaryApplied: () => { called = true; } }, emptyPlan());
    expect(called).toBe(false);
  });
});

describe("diccionarios durante una sincronización (spec 018)", () => {
  it("una palabra agregada después de tomar la copia no se pierde, ni la global ni la del espacio", async () => {
    const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), new FakeClock(10_000));
    await mgr.create({ name: "Uno", id: "ws-1" });
    const opened = await mgr.open("ws-1");
    if (!opened.ok) throw new Error("open");
    await saveWorkspaceWords(opened.value.store, ["alfa", "enmedio"]);
    const personal = new PersonalDictionary(new MemoryPersonalStore());
    await personal.add("alfa"); await personal.add("enmedio");
    const words = (t: string) => new Map([["app/personal-dictionary.txt", enc.encode(t)], ["workspaces/ws-1/dictionary.txt", enc.encode(t)]]);

    const res = await applyRemoteSync(
      { workspaces: mgr, assetsFor: makeAssetsFor(), onPersonalDictionaryApplied: (list, base) => personal.replaceAll(list, base) },
      emptyPlan({ localFiles: words("alfa\n"), toApplyLocally: words("alfa\nremota\n") }),
    );
    expect(res.ok).toBe(true);
    expect(personal.list()).toEqual(["alfa", "enmedio", "remota"]);
    expect(await loadWorkspaceWords(opened.value.store)).toEqual(["alfa", "enmedio", "remota"]);
  });
});
