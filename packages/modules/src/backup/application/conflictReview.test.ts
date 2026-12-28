import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { FakeClock, ok } from "@vnote/shared";
import {
  DocStore,
  HistoryService,
  PageService,
  PagesRepo,
  SqliteSnapshotRepo,
  defaultProps,
  fromYjs,
  inlineToText,
  toYjs,
  type Block,
} from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import type { ConflictRecord } from "../ports/syncStatePort";
import type { RollbackMeta, RollbackStore } from "../ports/rollbackPort";
import { MemorySyncStateStore } from "./testSupport/memorySyncStateStore";
import {
  canonicalBlocksSignature,
  cleanupLegacyConflictCopies,
  diffBlocks,
  filterLiveConflicts,
  loadConflictComparison,
  resolveConflict,
  runLegacyConflictCleanupOnce,
} from "./conflictReview";

const enc = new TextEncoder();

function block(id: string, text: string, type: Parameters<typeof defaultProps>[0] = "paragraph", extraProps: Record<string, unknown> = {}): Block {
  return {
    id,
    type,
    props: { ...defaultProps(type), ...extraProps },
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

function makeMemoryRollback(): RollbackStore & { saved: { meta: RollbackMeta; files: Map<string, Uint8Array> }[] } {
  const saved: { meta: RollbackMeta; files: Map<string, Uint8Array> }[] = [];
  return {
    saved,
    async save(meta, files) { saved.push({ meta, files }); },
    async latest() { return saved.at(-1)?.meta ?? null; },
    async load(id) { return saved.find((s) => s.meta.id === id)?.files ?? null; },
    async prune(keepLast) { if (saved.length > keepLast) saved.splice(0, saved.length - keepLast); },
  };
}

async function setup() {
  const clock = new FakeClock(10_000);
  const storage = new MemoryWorkspaceStorage();
  const workspaces = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
  const ws = await workspaces.create({ id: "ws-1", name: "Apuntes" });
  if (!ws.ok) throw new Error(ws.error.message);
  const opened = await workspaces.open("ws-1");
  if (!opened.ok) throw new Error(opened.error.message);
  const store = opened.value.store;
  const pages = new PagesRepo(store, clock);
  const svc = new PageService(store, clock);
  const deps = { workspaces, clock, deviceName: () => "Linux" };
  return { clock, workspaces, store, pages, svc, deps };
}

async function seedConflictCopy(
  env: Awaited<ReturnType<typeof setup>>,
  origId: string,
  hash: string,
  title: string,
  blocks: Block[],
  device = "Windows",
): Promise<ConflictRecord> {
  const conflictId = `${origId}-conflict-${hash}`;
  const conflictTitle = `${title} (conflicto - ${device}, 2026-12-28 10:00)`;
  await env.store.exec(
    `INSERT INTO pages(id, parent_id, position, title, icon, cover, kind, favorite, created_at, updated_at)
     VALUES (?, NULL, 'a9', ?, NULL, NULL, 'note', 0, ?, ?)`,
    [conflictId, conflictTitle, env.clock.now(), env.clock.now()],
  );
  const doc = new Y.Doc();
  toYjs(blocks, doc.getXmlFragment("doc"));
  await new DocStore(env.store, env.clock).appendUpdate(conflictId, Y.encodeStateAsUpdate(doc));
  return {
    id: conflictId,
    workspaceId: "ws-1",
    originalPageId: origId,
    conflictPageId: conflictId,
    title: conflictTitle,
    sourceDeviceName: device,
    conflictAt: env.clock.now(),
  };
}

async function pageBlocks(env: Awaited<ReturnType<typeof setup>>, pageId: string): Promise<Block[]> {
  const doc = await new DocStore(env.store, env.clock).loadIn(env.store, pageId);
  return fromYjs(doc.getXmlFragment("doc"));
}

describe("conflictReview (RF-107, RF-109, RF-110)", () => {
  it("diffBlocks alinea por id de bloque y marca unchanged/changed/added/removed", () => {
    const rows = diffBlocks(
      [
        { id: "b1", type: "paragraph", text: "Igual", depth: 0 },
        { id: "b2", type: "paragraph", text: "Local", depth: 0 },
        { id: "b3", type: "paragraph", text: "Solo local", depth: 0 },
      ],
      [
        { id: "b1", type: "paragraph", text: "Igual", depth: 0 },
        { id: "b2", type: "paragraph", text: "Remoto", depth: 0 },
        { id: "b4", type: "paragraph", text: "Solo remoto", depth: 0 },
      ],
    );
    expect(rows.map((r) => [r.status, r.local?.id ?? null, r.remote?.id ?? null])).toEqual([
      ["unchanged", "b1", "b1"],
      ["changed", "b2", "b2"],
      ["removed", "b3", null],
      ["added", null, "b4"],
    ]);
  });

  it("canonicalBlocksSignature distingue propiedades de bloques no textuales (diagrama/código)", () => {
    const d1: Block = { id: "a", type: "diagram", props: { data: '{"nodes":[1]}' }, content: [], children: [] };
    const d2: Block = { id: "b", type: "diagram", props: { data: '{"nodes":[1]}' }, content: [], children: [] };
    const d3: Block = { id: "c", type: "diagram", props: { data: '{"nodes":[2]}' }, content: [], children: [] };
    expect(canonicalBlocksSignature([d1])).toBe(canonicalBlocksSignature([d2]));
    expect(canonicalBlocksSignature([d1])).not.toBe(canonicalBlocksSignature([d3]));
  });

  it("loadConflictComparison devuelve títulos limpios, equipos, fechas, metadatos y filas", async () => {
    const env = await setup();
    const orig = await env.svc.createWithBlocks({ title: "Algoritmos" }, [block("b1", "Base"), block("b2", "Local")]);
    if (!orig.ok) throw new Error(orig.error.message);
    await env.pages.setIcon(orig.value.id, "📘");
    const rec = await seedConflictCopy(env, orig.value.id, "aaa111", "Algoritmos Remoto", [
      block("b1", "Base"),
      block("b2", "Remoto"),
    ]);

    const cmp = await loadConflictComparison(env.deps, rec);
    expect(cmp.ok).toBe(true);
    if (!cmp.ok) return;
    expect(cmp.value.localTitle).toBe("Algoritmos");
    expect(cmp.value.remoteTitle).toBe("Algoritmos Remoto");
    expect(cmp.value.localDeviceName).toBe("Linux");
    expect(cmp.value.remoteDeviceName).toBe("Windows");
    expect(cmp.value.metadataDiffs).toContain("icon");
    expect(cmp.value.sameContent).toBe(false);
    expect(cmp.value.rows.some((r) => r.status === "changed")).toBe(true);
  });

  it("resolveConflict keep_local guarda la copia en Versiones y manda la copia a la papelera", async () => {
    const env = await setup();
    const orig = await env.svc.createWithBlocks({ title: "Notas" }, [block("b1", "Texto local")]);
    if (!orig.ok) throw new Error(orig.error.message);
    const rec = await seedConflictCopy(env, orig.value.id, "bbb222", "Notas", [block("b1", "Texto remoto")]);

    const res = await resolveConflict(env.deps, rec, "keep_local");
    expect(res).toEqual(ok(undefined));
    expect((await pageBlocks(env, orig.value.id)).map((b) => inlineToText(b.content as never))).toEqual(["Texto local"]);
    const copy = await env.pages.get(rec.conflictPageId);
    expect(copy.ok && copy.value.deletedAt !== null).toBe(true);

    const history = new HistoryService(new SqliteSnapshotRepo(env.store, env.clock), env.clock);
    const versions = await history.list(orig.value.id);
    const previews = await Promise.all(versions.map((v) => history.previewText(v.id)));
    expect(previews.some((p) => p?.includes("Texto remoto"))).toBe(true);
    expect(versions.some((v) => v.sourceDeviceName === "Windows" && v.sourceKind === "conflict_resolution")).toBe(true);
  });

  it("resolveConflict keep_remote respalda el original en Versiones, aplica remoto y manda la copia a la papelera", async () => {
    const env = await setup();
    const orig = await env.svc.createWithBlocks({ title: "Original" }, [block("b1", "Texto local")]);
    if (!orig.ok) throw new Error(orig.error.message);
    const rec = await seedConflictCopy(env, orig.value.id, "ccc333", "Remoto", [block("b1", "Texto remoto")]);

    const res = await resolveConflict(env.deps, rec, "keep_remote");
    expect(res).toEqual(ok(undefined));
    const afterOrig = await env.pages.get(orig.value.id);
    expect(afterOrig.ok && afterOrig.value.title).toBe("Remoto");
    expect((await pageBlocks(env, orig.value.id)).map((b) => inlineToText(b.content as never))).toEqual(["Texto remoto"]);
    const copy = await env.pages.get(rec.conflictPageId);
    expect(copy.ok && copy.value.deletedAt !== null).toBe(true);

    const history = new HistoryService(new SqliteSnapshotRepo(env.store, env.clock), env.clock);
    const versions = await history.list(orig.value.id);
    const previews = await Promise.all(versions.map((v) => history.previewText(v.id)));
    expect(previews.some((p) => p?.includes("Texto local"))).toBe(true);
    expect(versions.some((v) => v.sourceDeviceName === "Linux" && v.sourceKind === "conflict_resolution")).toBe(true);
  });

  it("resolveConflict keep_both crea una página nueva con id distinto y manda la copia de conflicto a la papelera", async () => {
    const env = await setup();
    const orig = await env.svc.createWithBlocks({ title: "Sistemas" }, [block("b1", "Local")]);
    if (!orig.ok) throw new Error(orig.error.message);
    const rec = await seedConflictCopy(env, orig.value.id, "ddd444", "Sistemas", [block("b1", "Remoto")], "Windows");

    const res = await resolveConflict(env.deps, rec, "keep_both");
    expect(res).toEqual(ok(undefined));
    const copy = await env.pages.get(rec.conflictPageId);
    expect(copy.ok && copy.value.deletedAt !== null).toBe(true);

    const live = await env.store.query<{ id: string; title: string }>("SELECT id, title FROM pages WHERE deleted_at IS NULL ORDER BY title");
    expect(live).toHaveLength(2);
    expect(live.some((p) => p.id === orig.value.id)).toBe(true);
    const extra = live.find((p) => p.id !== orig.value.id)!;
    expect(extra.id).not.toBe(rec.conflictPageId);
    expect(extra.title).toBe("Sistemas (Windows)");
    expect((await pageBlocks(env, extra.id)).map((b) => inlineToText(b.content as never))).toEqual(["Remoto"]);
  });

  it("filterLiveConflicts descarta conflictos cuya copia fue enviada a la papelera o renombrada", () => {
    const rec: ConflictRecord = {
      id: "p1-conflict-aa",
      workspaceId: "ws-1",
      originalPageId: "p1",
      conflictPageId: "p1-conflict-aa",
      title: "Nota (conflicto - Windows, 2026-12-28 10:00)",
      sourceDeviceName: "Windows",
      conflictAt: 1000,
    };
    const liveFiles = new Map([
      ["workspaces/ws-1/data/p1-conflict-aa.json", enc.encode(JSON.stringify({ deletedAt: null, title: rec.title }))],
    ]);
    const trashedFiles = new Map([
      ["workspaces/ws-1/data/p1-conflict-aa.json", enc.encode(JSON.stringify({ deletedAt: 2000, title: rec.title }))],
    ]);
    const renamedFiles = new Map([
      ["workspaces/ws-1/data/p1-conflict-aa.json", enc.encode(JSON.stringify({ deletedAt: null, title: "Nota" }))],
    ]);
    expect(filterLiveConflicts([rec], liveFiles)).toHaveLength(1);
    expect(filterLiveConflicts([rec], trashedFiles)).toHaveLength(0);
    expect(filterLiveConflicts([rec], renamedFiles)).toHaveLength(0);
    expect(filterLiveConflicts([rec], new Map())).toHaveLength(0);
  });

  it("cleanupLegacyConflictCopies y runLegacyConflictCleanupOnce mandan copias iguales a papelera tras rollback y dejan las distintas", async () => {
    const env = await setup();
    const orig = await env.svc.createWithBlocks({ title: "Igual" }, [block("b1", "Mismo contenido")]);
    const origDiag = await env.svc.createWithBlocks({ title: "Diagrama" }, [
      { id: "d1", type: "diagram", props: { data: '{"nodes":[1]}' }, content: [], children: [] },
    ]);
    if (!orig.ok || !origDiag.ok) throw new Error("create");
    const sameCopy = await seedConflictCopy(env, orig.value.id, "eee555", "Igual", [block("x1", "Mismo contenido")]);
    const diffDiag = await seedConflictCopy(env, origDiag.value.id, "fff666", "Diagrama", [
      { id: "d1", type: "diagram", props: { data: '{"nodes":[99]}' }, content: [], children: [] },
    ]);

    const direct = await cleanupLegacyConflictCopies(env.deps, "ws-1", 50_000);
    expect(direct.ok).toBe(true);
    if (!direct.ok) return;
    expect(direct.value.trashed).toBe(1);
    expect(direct.value.toReview.map((r) => r.conflictPageId)).toEqual([diffDiag.conflictPageId]);
    expect((await env.pages.get(sameCopy.conflictPageId)).ok && (await env.pages.get(sameCopy.conflictPageId) as { ok: true; value: { deletedAt: number | null } }).value.deletedAt).not.toBeNull();

    // Re-crear copia igual para probar runLegacyConflictCleanupOnce con rollback e idempotencia
    const sameCopy2 = await seedConflictCopy(env, orig.value.id, "aaa999", "Igual", [block("z1", "Mismo contenido")]);
    const syncState = new MemorySyncStateStore({
      deviceId: "dev-1",
      deviceName: "Linux",
      destinationFingerprint: null,
      baseManifest: null,
      tombstones: [],
      pendingConflicts: [],
      lastSyncAt: null,
    });
    const rollbackStore = makeMemoryRollback();
    const first = await runLegacyConflictCleanupOnce({
      ...env.deps,
      syncState,
      rollbackStore,
      buildLocalSnapshot: async () => ({ files: new Map([["app/workspaces.json", enc.encode("{}")]]) }),
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.skipped).toBe(false);
    expect(first.value.trashed).toBe(1);
    expect(rollbackStore.saved).toHaveLength(1);
    expect(first.value.toReview.map((r) => r.conflictPageId)).toEqual([diffDiag.conflictPageId]);
    const st = await syncState.load();
    expect(st?.conflictCleanupDone).toBe(true);
    expect(st?.pendingConflicts.map((c) => c.conflictPageId)).toEqual([diffDiag.conflictPageId]);
    expect((await env.pages.get(sameCopy2.conflictPageId)).ok && (await env.pages.get(sameCopy2.conflictPageId) as { ok: true; value: { deletedAt: number | null } }).value.deletedAt).not.toBeNull();

    // Segunda ejecución se omite
    const second = await runLegacyConflictCleanupOnce({ ...env.deps, syncState, rollbackStore });
    expect(second.ok && second.value.skipped).toBe(true);
  });
});
