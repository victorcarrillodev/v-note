import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { FakeClock, err, ok } from "@vnote/shared";
import {
  DatabaseService,
  DocStore,
  HistoryService,
  MemoryAssetStore,
  PageService,
  PagesRepo,
  SearchIndex,
  SqliteSnapshotRepo,
  defaultProps,
  fromYjs,
  inlineToText,
  toYjs,
  type Block,
  type SqlStore,
} from "@vnote/modules/content";
import { updateFor } from "@vnote/modules/content/testing/builders";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import {
  sha256Hex,
  type BackupDestination,
  type RemoteManifest,
  type RemoteRevision,
} from "../domain/destination";
import { insertStickies } from "../domain/stickies";
import { AppBackupService } from "./appBackupService";
import { applyRemoteSync } from "./applyRemoteSync";
import { resolveConflict } from "./conflictReview";
import { MemorySyncStateStore } from "./testSupport/memorySyncStateStore";
import { UnifiedBackupController } from "./unifiedBackupController";

function createSharedCloudDestination() {
  const files = new Map<string, Uint8Array>();
  let manifest: RemoteManifest | null = null;
  let revSeq = 0;

  const cloneMap = (src: Map<string, Uint8Array>): Map<string, Uint8Array> => {
    const out = new Map<string, Uint8Array>();
    for (const [k, v] of src) out.set(k, new Uint8Array(v));
    return out;
  };

  const dest: BackupDestination & {
    files: Map<string, Uint8Array>;
    getManifest: () => RemoteManifest | null;
  } = {
    kind: "github",
    files,
    getManifest: () => manifest,
    async checkConnection() {
      return ok({ kind: "github", label: "vic/vnote-sync", writable: true });
    },
    async readManifest() {
      return ok(manifest ? (JSON.parse(JSON.stringify(manifest)) as RemoteManifest) : null);
    },
    async downloadFiles(paths) {
      const out = new Map<string, Uint8Array>();
      for (const p of paths) {
        const b = files.get(p);
        if (b) out.set(p, new Uint8Array(b));
      }
      return ok(out);
    },
    async downloadAll() {
      return ok(cloneMap(files));
    },
    async applyChanges(ops) {
      const currentRev = manifest?.revision ?? null;
      if (ops.expectedRevision !== undefined && ops.expectedRevision !== currentRev) {
        return err({ kind: "REF_CONFLICT", message: "El respaldo remoto cambió", retryable: true });
      }
      for (const f of ops.put) files.set(f.path, new Uint8Array(f.bytes));
      for (const p of ops.remove) files.delete(p);
      const nextRev = `rev-${++revSeq}`;
      manifest = {
        ...(JSON.parse(JSON.stringify(ops.nextManifest)) as RemoteManifest),
        revision: nextRev,
      };
      return ok({
        manifest,
        uploaded: ops.put.length,
        updated: 0,
        removed: ops.remove.length,
      });
    },
    async listRevisions() {
      const list: RemoteRevision[] = [];
      return ok(list);
    },
  };

  return dest;
}

async function createDevice(opts: {
  deviceId: string;
  deviceName: string;
  dest: BackupDestination;
  startMs?: number;
  initialPrefs?: Record<string, unknown>;
}) {
  const clock = new FakeClock(opts.startMs ?? 10_000);
  const storage = new MemoryWorkspaceStorage();
  const mgr = new WorkspaceManager(new MemoryConfigStore(), storage, clock);
  const assetsByLoc = new Map<string, MemoryAssetStore>();
  const assetsFor = (location: string) => {
    let a = assetsByLoc.get(location);
    if (!a) {
      a = new MemoryAssetStore();
      assetsByLoc.set(location, a);
    }
    return a;
  };
  let prefs: Record<string, unknown> = { ...(opts.initialPrefs ?? {}) };

  const syncState = new MemorySyncStateStore({
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    destinationFingerprint: "github:vic/vnote-sync",
    baseManifest: null,
    tombstones: [],
    pendingConflicts: [],
    lastSyncAt: null,
  });

  const service = new AppBackupService({
    workspaces: mgr,
    assetsFor,
    clock,
    device: { deviceId: opts.deviceId, deviceName: opts.deviceName },
    portablePreferences: () => prefs,
  });

  const controller = new UnifiedBackupController({
    service,
    destination: async () => ok(opts.dest),
    clock,
    pollIntervalMs: null,
    bidirectional: {
      syncState,
      buildLocalState: (o) => service.buildLocalState(o),
      buildManifestV4: (f, p, o) => service.buildManifestV4(f, p, o),
      applyRemote: async (plan) => {
        const res = await applyRemoteSync(
          {
            workspaces: mgr,
            assetsFor,
            onPreferencesApplied: (next) => {
              prefs = { ...prefs, ...next };
            },
          },
          plan,
        );
        if (!res.ok) throw new Error(res.error.message);
        return res.value;
      },
    },
  });

  return {
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    clock,
    mgr,
    assetsFor,
    syncState,
    service,
    controller,
    getPrefs: () => prefs,
  };
}

function blockWithId(id: string, text: string, extra: Partial<Block> = {}): Block {
  return {
    id,
    type: "paragraph",
    props: defaultProps("paragraph"),
    content: [{ type: "text", text, styles: {} }],
    children: [],
    ...extra,
  };
}

function replaceBlocksUpdate(blocks: Block[]): Uint8Array {
  const doc = new Y.Doc();
  toYjs(blocks, doc.getXmlFragment("doc"));
  return Y.encodeStateAsUpdate(doc);
}

/** Reemplaza todo el contenido Yjs de una página con `blocks` (emula una edición que conserva los `id` de bloque). */
async function overwritePageBlocks(
  store: SqlStore,
  clock: FakeClock,
  pageId: string,
  blocks: Block[],
): Promise<void> {
  const svc = new PageService(store, clock);
  // Limpiamos page_docs y guardamos el estado Yjs nuevo para evitar duplicar blockGroup en Yjs.
  await store.exec("DELETE FROM page_docs WHERE page_id = ?", [pageId]);
  const res = await svc.saveUpdate(pageId, replaceBlocksUpdate(blocks));
  if (!res.ok) throw new Error(res.error.message);
}

function blocksText(blocks: Block[]): string[] {
  return blocks.map((b) => (Array.isArray(b.content) ? inlineToText(b.content) : ""));
}

describe("Spec 018 §8 — Reproducción de conflictos falsos y pérdida de datos (T-105 / T-106)", () => {
  describe("T-106a — Idempotencia de bytes al aplicar remoto y volver a serializar", () => {
    it("aplicar archivos remotos (página, stickies, base de datos y etiquetas) en equipo B y re-serializar produce los mismos hashes SHA-256", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      const wsA = await devA.mgr.create({ id: "ws-1", name: "Apuntes" });
      if (!wsA.ok) throw new Error(wsA.error.message);
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);

      const pageSvcA = new PageService(openA.value.store, devA.clock);
      const p1 = await pageSvcA.create({ title: "Redes" });
      if (!p1.ok) throw new Error(p1.error.message);
      await pageSvcA.saveUpdate(p1.value.id, updateFor([blockWithId("blk-1", "Modelo OSI"), blockWithId("blk-2", "TCP/IP")]));

      // Etiquetas
      await openA.value.store.exec("INSERT INTO tags(id, name, color, created_at) VALUES ('tag-1', 'Sistemas', 'blue', 10000)");
      await openA.value.store.exec("INSERT INTO page_tags(page_id, tag_id) VALUES (?, 'tag-1')", [p1.value.id]);

      // Base de datos
      const dbSvcA = new DatabaseService(openA.value.store, devA.clock);
      const dbRes = await dbSvcA.createDatabase({ name: "Tareas" });
      if (!dbRes.ok) throw new Error(dbRes.error.message);

      // Sticky notes
      await openA.value.store.transaction(async (tx) => {
        await insertStickies(tx, {
          boards: [{ id: "board-1", name: "Tablero", view_mode: "canvas", sort_order: 0, created_at: 10_000, updated_at: 10_000 }],
          groups: [{ id: "grp-1", board_id: "board-1", title: "Pendientes", color: "#5f8efc", x: 10, y: 10, width: 320, height: 260, collapsed: 0 }],
          notes: [{
            id: "note-1", board_id: "board-1", group_id: "grp-1", title: "Repasar DNS", body: "Registros A y CNAME",
            color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null,
            sort_order: 0, x: 20, y: 60, width: 220, height: 180, reminder_at: null, created_at: 10_000, updated_at: 10_000,
          }],
        });
      });

      const snapA = await devA.service.buildLocalState();
      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      const snapB = await devB.service.buildLocalState();

      // Todos los archivos del espacio en B deben tener el mismo SHA-256 que en A
      const diffs: string[] = [];
      for (const [path, bytesA] of snapA.files) {
        const bytesB = snapB.files.get(path);
        if (!bytesB) {
          diffs.push(`${path}: falta en equipo B`);
          continue;
        }
        const shaA = await sha256Hex(bytesA);
        const shaB = await sha256Hex(bytesB);
        if (shaA !== shaB) {
          diffs.push(`${path}: SHA difiere (A=${shaA.slice(0, 8)}, B=${shaB.slice(0, 8)})`);
        }
      }
      expect(diffs).toEqual([]);

      // Un segundo ciclo en B sin ediciones no debe detectar ningún cambio que subir
      const syncB2 = await devB.controller.runBidirectionalSync();
      expect(syncB2.status).toBe("unchanged");

      devA.controller.dispose();
      devB.controller.dispose();
    });

    it("app/workspaces.json tras fusionar workspaces de dos equipos es idempotente en el siguiente ciclo (version 3 vs 4)", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      // Cada equipo crea un espacio antes de sincronizar -> fuerza mergeWorkspacesPath
      await devA.mgr.create({ id: "ws-a", name: "Espacio A" });
      await devB.mgr.create({ id: "ws-b", name: "Espacio B" });

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      // Tras el ciclo de fusión, el baseManifest de B guarda app/workspaces.json generado por mergeWorkspacesPath.
      // Si buildLocalState en el siguiente ciclo produce bytes distintos, B cree que hubo un cambio local falso.
      const baseWsSha = (await devB.syncState.load())?.baseManifest?.files["app/workspaces.json"]?.sha256;
      const snapBAfter = await devB.service.buildLocalState();
      const localWsSha = await sha256Hex(snapBAfter.files.get("app/workspaces.json")!);

      expect(localWsSha).toBe(baseWsSha);

      devA.controller.dispose();
      devB.controller.dispose();
    });

    it("toYjs -> fromYjs conserva bloques cuyo contenido en línea es solo math, shortcut o linkMention (sin Y.XmlText)", () => {
      const original: Block[] = [
        {
          id: "blk-math",
          type: "paragraph",
          props: defaultProps("paragraph"),
          content: [{ type: "math", formula: "E = mc^2" }],
          children: [],
        },
        {
          id: "blk-shortcut",
          type: "paragraph",
          props: defaultProps("paragraph"),
          content: [{ type: "shortcut", keys: "Ctrl+K" }],
          children: [],
        },
        {
          id: "blk-linkmention",
          type: "paragraph",
          props: defaultProps("paragraph"),
          content: [{ type: "linkMention", url: "https://example.com", title: "Ejemplo" }],
          children: [],
        },
      ];

      const doc = new Y.Doc();
      toYjs(original, doc.getXmlFragment("doc"));
      const restored = fromYjs(doc.getXmlFragment("doc"));

      expect(restored).toEqual(original);
    });

    it("solo abrir/leer una página (get + load + recordVisit) no marca el espacio como modificado para sincronizar (RF-98)", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Linux A", dest: cloud, startMs: 10_000 });
      await devA.mgr.create({ id: "ws-1", name: "Estudio" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      const p1 = await new PageService(openA.value.store, devA.clock).create({ title: "Lectura" });
      if (!p1.ok) throw new Error(p1.error.message);

      await devA.controller.runBidirectionalSync();
      const beforeSnap = await devA.service.buildLocalState();
      const beforePageSha = await sha256Hex(beforeSnap.files.get(`workspaces/ws-1/data/${p1.value.id}.json`)!);

      const writes: string[] = [];
      const off = devA.mgr.onWrite((wsId) => writes.push(wsId));

      // Simula lo que hace WorkspaceController.select + PageEditor al abrir una página sin editarla
      devA.clock.advance(60_000);
      await new PagesRepo(openA.value.store, devA.clock).get(p1.value.id);
      await new DocStore(openA.value.store, devA.clock).load(p1.value.id);
      await new SearchIndex(openA.value.store, devA.clock).recordVisit(p1.value.id);
      off();

      const afterSnap = await devA.service.buildLocalState();
      const afterPageSha = await sha256Hex(afterSnap.files.get(`workspaces/ws-1/data/${p1.value.id}.json`)!);

      expect(afterPageSha).toBe(beforePageSha);
      // Abrir/visitar una página no debería disparar workspaces.onWrite (que marca el espacio como modificado en useUnifiedBackup)
      expect(writes).toEqual([]);

      devA.controller.dispose();
    });
  });

  describe("T-106b — Conservación de id de bloque al serializar y restaurar", () => {
    it("conserva los block.id intactos (incluidos bloques anidados y columnas) al sincronizar de A hacia B", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Estudio" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);

      const blocks: Block[] = [
        {
          id: "id-heading-1",
          type: "heading",
          props: defaultProps("heading"),
          content: [{ type: "text", text: "Tema 1", styles: {} }],
          children: [],
        },
        {
          id: "id-parent-1",
          type: "bulletListItem",
          props: defaultProps("bulletListItem"),
          content: [{ type: "text", text: "Padre", styles: {} }],
          children: [
            {
              id: "id-child-1",
              type: "bulletListItem",
              props: defaultProps("bulletListItem"),
              content: [{ type: "text", text: "Hijo", styles: {} }],
              children: [],
            },
          ],
        },
        {
          id: "id-cols-1",
          type: "columnList",
          props: {},
          content: undefined,
          children: [
            {
              id: "id-col-left",
              type: "column",
              props: { width: 40 },
              content: undefined,
              children: [blockWithId("id-in-col-left", "Izquierda")],
            },
            {
              id: "id-col-right",
              type: "column",
              props: { width: 60 },
              content: undefined,
              children: [blockWithId("id-in-col-right", "Derecha")],
            },
          ],
        },
      ];

      const p1 = await new PageService(openA.value.store, devA.clock).create({ title: "Bloques con ID" });
      if (!p1.ok) throw new Error(p1.error.message);
      await new PageService(openA.value.store, devA.clock).saveUpdate(p1.value.id, updateFor(blocks));

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      const docB = await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id);
      const restored = fromYjs(docB.getXmlFragment("doc"));

      const collectIds = (list: Block[]): string[] => list.flatMap((b) => [b.id, ...collectIds(b.children)]);
      expect(collectIds(restored)).toEqual([
        "id-heading-1",
        "id-parent-1",
        "id-child-1",
        "id-cols-1",
        "id-col-left",
        "id-in-col-left",
        "id-col-right",
        "id-in-col-right",
      ]);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });

  describe("T-105a — Solo metadatos (RF-98)", () => {
    it("dos equipos con el mismo contenido de bloques pero distinta updatedAt / position / favorite no generan conflicto ni copia duplicada", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Común" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      const p1 = await new PageService(openA.value.store, devA.clock).create({ title: "Sistemas" });
      const p2 = await new PageService(openA.value.store, devA.clock).create({ title: "Otra" });
      if (!p1.ok || !p2.ok) throw new Error("create pages");
      await new PageService(openA.value.store, devA.clock).saveUpdate(
        p1.value.id,
        updateFor([blockWithId("b1", "Contenido idéntico")]),
      );

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      // Offline: A cambia favorite; B cambia position (mueve p1 después de p2) -> mismo contenido de bloques, solo metadatos
      devA.clock.set(20_000);
      await new PagesRepo(openA.value.store, devA.clock).setFavorite(p1.value.id, true);
      await devA.controller.runBidirectionalSync();

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      devB.clock.set(25_000);
      await new PagesRepo(openB.value.store, devB.clock).move(p1.value.id, null, { afterId: p2.value.id });

      await devB.controller.runBidirectionalSync();

      expect(devB.controller.status().state).toBe("ok");
      expect(devB.controller.status().pendingConflicts ?? []).toHaveLength(0);
      const pagesB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages ORDER BY id");
      expect(pagesB.filter((p) => p.title.includes("(conflicto"))).toHaveLength(0);
      expect(pagesB).toHaveLength(2);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });

  describe("T-105b — Bloques distintos (RF-99)", () => {
    it("equipo A edita bloque 1 y equipo B edita bloque 2 -> combina ambos cambios en la misma página sin copia de conflicto", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Común" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      const p1 = await new PageService(openA.value.store, devA.clock).create({ title: "Apuntes" });
      if (!p1.ok) throw new Error(p1.error.message);
      await new PageService(openA.value.store, devA.clock).saveUpdate(
        p1.value.id,
        updateFor([blockWithId("b1", "Bloque 1 base"), blockWithId("b2", "Bloque 2 base")]),
      );

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      // Offline: A edita b1; B edita b2
      devA.clock.set(20_000);
      await overwritePageBlocks(openA.value.store, devA.clock, p1.value.id, [
        blockWithId("b1", "Bloque 1 editado en A"),
        blockWithId("b2", "Bloque 2 base"),
      ]);
      await devA.controller.runBidirectionalSync();

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      devB.clock.set(25_000);
      await overwritePageBlocks(openB.value.store, devB.clock, p1.value.id, [
        blockWithId("b1", "Bloque 1 base"),
        blockWithId("b2", "Bloque 2 editado en B"),
      ]);
      await devB.controller.runBidirectionalSync();
      await devA.controller.runBidirectionalSync();

      expect(devB.controller.status().state).toBe("ok");
      expect(devB.controller.status().pendingConflicts ?? []).toHaveLength(0);

      const pagesB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages");
      expect(pagesB).toHaveLength(1);

      const docB = await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id);
      const textsB = blocksText(fromYjs(docB.getXmlFragment("doc")));
      expect(textsB).toEqual(["Bloque 1 editado en A", "Bloque 2 editado en B"]);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });

  describe("T-105c — Mismo bloque (RF-100 / RF-103)", () => {
    it("ambos equipos editan bloque 1 -> conserva la versión más reciente sin copia duplicada y guarda el perdedor en Versiones", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Común" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      const p1 = await new PageService(openA.value.store, devA.clock).create({ title: "Algoritmos" });
      if (!p1.ok) throw new Error(p1.error.message);
      await new PageService(openA.value.store, devA.clock).saveUpdate(
        p1.value.id,
        updateFor([blockWithId("b1", "Texto inicial")]),
      );

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      // A edita b1 en t=20_000; B edita b1 en t=25_000 (B es más reciente)
      devA.clock.set(20_000);
      await overwritePageBlocks(openA.value.store, devA.clock, p1.value.id, [
        blockWithId("b1", "Edición de A"),
      ]);
      await devA.controller.runBidirectionalSync();

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      devB.clock.set(25_000);
      await overwritePageBlocks(openB.value.store, devB.clock, p1.value.id, [
        blockWithId("b1", "Edición de B (más reciente)"),
      ]);
      await devB.controller.runBidirectionalSync();

      // RF-103: no debe crear página duplicada "(conflicto - ...)"
      const pagesB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages");
      expect(pagesB).toHaveLength(1);
      expect(devB.controller.status().state).toBe("ok");

      const docB = await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id);
      expect(blocksText(fromYjs(docB.getXmlFragment("doc")))).toEqual(["Edición de B (más reciente)"]);

      // RF-103: la versión que perdió (A) debe quedar guardada en Versiones (page_snapshots)
      const historyB = new HistoryService(new SqliteSnapshotRepo(openB.value.store, devB.clock), devB.clock);
      const versions = await historyB.list(p1.value.id);
      const previews = await Promise.all(versions.map((v) => historyB.previewText(v.id)));
      expect(previews.some((text) => text?.includes("Edición de A"))).toBe(true);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });

  describe("T-105d — Borrar y editar (RF-101)", () => {
    it("equipo A borra bloque 2 (más reciente) y equipo B edita bloque 2 -> gana la edición de B sin copia duplicada", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Común" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      const p1 = await new PageService(openA.value.store, devA.clock).create({ title: "Borrador" });
      if (!p1.ok) throw new Error(p1.error.message);
      await new PageService(openA.value.store, devA.clock).saveUpdate(
        p1.value.id,
        updateFor([blockWithId("b1", "Bloque 1"), blockWithId("b2", "Bloque 2 original")]),
      );

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      // A borra b2 en t=30_000 (más reciente); B edita b2 en t=20_000 (offline)
      devA.clock.set(30_000);
      await overwritePageBlocks(openA.value.store, devA.clock, p1.value.id, [
        blockWithId("b1", "Bloque 1"),
      ]);
      await devA.controller.runBidirectionalSync();

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      devB.clock.set(20_000);
      await overwritePageBlocks(openB.value.store, devB.clock, p1.value.id, [
        blockWithId("b1", "Bloque 1"),
        blockWithId("b2", "Bloque 2 editado en B"),
      ]);
      await devB.controller.runBidirectionalSync();
      await devA.controller.runBidirectionalSync();

      const pagesB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages");
      expect(pagesB).toHaveLength(1);

      const docB = await new DocStore(openB.value.store, devB.clock).loadIn(openB.value.store, p1.value.id);
      expect(blocksText(fromYjs(docB.getXmlFragment("doc")))).toEqual(["Bloque 1", "Bloque 2 editado en B"]);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });

  describe("T-105e — Sticky notes e isCanonicalSyncPath (RF-102)", () => {
    it("AppBackupService.syncTo incluye stickies.json en isCanonicalSyncPath al bajar un espacio nuevo/actualizado", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Post-its" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      await openA.value.store.transaction(async (tx) => {
        await insertStickies(tx, {
          boards: [{ id: "board-1", name: "General", view_mode: "canvas", sort_order: 0, created_at: 10_000, updated_at: 10_000 }],
          groups: [],
          notes: [{
            id: "note-a", board_id: "board-1", group_id: null, title: "Nota de A", body: "No perder",
            color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null,
            sort_order: 0, x: 10, y: 10, width: 200, height: 180, reminder_at: null, created_at: 10_000, updated_at: 10_000,
          }],
        });
      });

      // Subida con syncTo (usa isCanonicalSyncPath al hacer pull en el segundo equipo)
      const upA = await devA.service.syncTo(cloud);
      expect(upA.status).toBe("success");
      expect(cloud.getManifest()?.files["workspaces/ws-1/stickies.json"]).toBeDefined();

      const pullB = await devB.service.syncTo(cloud);
      expect(["success", "unchanged"]).toContain(pullB.status);

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      const notesB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM sticky_notes");
      expect(notesB.map((n) => n.id)).toEqual(["note-a"]);

      devA.controller.dispose();
      devB.controller.dispose();
    });

    it("sincronización bidireccional: dos equipos que agregan sticky notes distintas conservan ambas sin perder la remota", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Post-its" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      await openA.value.store.transaction(async (tx) => {
        await insertStickies(tx, {
          boards: [{ id: "board-1", name: "General", view_mode: "canvas", sort_order: 0, created_at: 10_000, updated_at: 10_000 }],
          groups: [],
          notes: [{
            id: "note-base", board_id: "board-1", group_id: null, title: "Base", body: "",
            color: "#fcf75f", color_style: "fill", tags_json: "[]", pinned: 0, archived: 0, trashed_at: null,
            sort_order: 0, x: 10, y: 10, width: 200, height: 180, reminder_at: null, created_at: 10_000, updated_at: 10_000,
          }],
        });
      });

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      // A agrega note-a y sincroniza en t=20_000
      devA.clock.set(20_000);
      await openA.value.store.exec(
        `INSERT INTO sticky_notes(id, board_id, group_id, title, body, color, color_style, tags_json, pinned, archived, trashed_at, sort_order, x, y, width, height, reminder_at, created_at, updated_at)
         VALUES ('note-a', 'board-1', NULL, 'Nota A', 'Hecha en Windows', '#fcf75f', 'fill', '[]', 0, 0, NULL, 1, 240, 10, 200, 180, NULL, 20000, 20000)`,
      );
      await devA.controller.runBidirectionalSync();

      // B agrega note-b offline y sincroniza en t=25_000 (nowMs > remoteManifest.updatedAt)
      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      devB.clock.set(25_000);
      await openB.value.store.exec(
        `INSERT INTO sticky_notes(id, board_id, group_id, title, body, color, color_style, tags_json, pinned, archived, trashed_at, sort_order, x, y, width, height, reminder_at, created_at, updated_at)
         VALUES ('note-b', 'board-1', NULL, 'Nota B', 'Hecha en Linux', '#5f8efc', 'fill', '[]', 0, 0, NULL, 1, 10, 220, 200, 180, NULL, 25000, 25000)`,
      );
      await devB.controller.runBidirectionalSync();
      await devA.controller.runBidirectionalSync();

      const notesB = await openB.value.store.query<{ id: string }>("SELECT id FROM sticky_notes ORDER BY id");
      const notesA = await openA.value.store.query<{ id: string }>("SELECT id FROM sticky_notes ORDER BY id");
      expect(notesB.map((n) => n.id)).toEqual(["note-a", "note-b", "note-base"]);
      expect(notesA.map((n) => n.id)).toEqual(["note-a", "note-b", "note-base"]);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });

  describe("RF-109 — Propagación de resolución de conflicto entre equipos", () => {
    it("resolver en equipo A limpia el aviso de conflicto en equipo B al sincronizar", async () => {
      const cloud = createSharedCloudDestination();
      const devA = await createDevice({ deviceId: "dev-a", deviceName: "Windows A", dest: cloud, startMs: 10_000 });
      const devB = await createDevice({ deviceId: "dev-b", deviceName: "Linux B", dest: cloud, startMs: 10_000 });

      await devA.mgr.create({ id: "ws-1", name: "Común" });
      const openA = await devA.mgr.open("ws-1");
      if (!openA.ok) throw new Error(openA.error.message);
      const p1 = await new PageService(openA.value.store, devA.clock).createWithBlocks(
        { title: "Guía" },
        [blockWithId("b1", "Texto original")],
      );
      if (!p1.ok) throw new Error(p1.error.message);

      // Copia heredada existente en ambos equipos
      const conflictId = `${p1.value.id}-conflict-deadbeef`;
      const conflictTitle = "Guía (conflicto - Tablet, 2026-12-28 10:00)";
      await openA.value.store.exec(
        "INSERT INTO pages(id, parent_id, position, title, icon, cover, kind, favorite, created_at, updated_at) VALUES (?, NULL, 'a9', ?, NULL, NULL, 'note', 0, 10000, 10000)",
        [conflictId, conflictTitle],
      );
      await overwritePageBlocks(openA.value.store, devA.clock, conflictId, [blockWithId("b1", "Texto conflicto")]);

      await devA.controller.runBidirectionalSync();
      await devB.controller.runBidirectionalSync();

      const rec = {
        id: conflictId,
        workspaceId: "ws-1",
        originalPageId: p1.value.id,
        conflictPageId: conflictId,
        title: conflictTitle,
        sourceDeviceName: "Tablet",
        conflictAt: 10_000,
      };
      await devA.controller.addPendingConflicts([rec]);
      await devB.controller.addPendingConflicts([rec]);
      expect(devB.controller.status().state).toBe("conflict");

      // A resuelve con keep_both (crea página normal y manda la copia de conflicto a la papelera)
      devA.clock.set(30_000);
      const resolved = await resolveConflict({ workspaces: devA.mgr, clock: devA.clock, deviceName: () => "Windows A" }, rec, "keep_both");
      expect(resolved.ok).toBe(true);
      await devA.controller.removeConflict(rec.id);
      await devA.controller.runBidirectionalSync();

      // Al sincronizar B, el aviso desaparece automáticamente porque la copia ya está en papelera
      await devB.controller.runBidirectionalSync();
      expect(devB.controller.status().state).toBe("ok");
      expect(devB.controller.status().pendingConflicts ?? []).toHaveLength(0);

      const openB = await devB.mgr.open("ws-1");
      if (!openB.ok) throw new Error(openB.error.message);
      const liveB = await openB.value.store.query<{ id: string; title: string }>("SELECT id, title FROM pages WHERE deleted_at IS NULL");
      expect(liveB).toHaveLength(2);
      expect(liveB.some((p) => p.title.includes("(conflicto -"))).toBe(false);

      devA.controller.dispose();
      devB.controller.dispose();
    });
  });
});
