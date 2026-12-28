import * as Y from "yjs";
import { appError, err, ok, stableJson, type Clock, type Result } from "@vnote/shared";
import {
  DocStore,
  HistoryService,
  PageService,
  PagesRepo,
  SqliteSnapshotRepo,
  fromYjs,
  inlineToText,
  toYjs,
  type Block,
  type Page,
  type SqlStore,
} from "@vnote/modules/content";
import type { WorkspaceManager } from "@vnote/modules/workspaces";
import type { ConflictRecord, SyncStateStore } from "../ports/syncStatePort";
import type { RollbackStore } from "../ports/rollbackPort";
import { createSafetyRollback } from "./rollbackService";
import type {
  ConflictComparisonData,
  ConflictDiffBlockItem,
  ConflictDiffRow,
  ConflictResolutionChoice,
} from "../domain/conflictReviewTypes";

/** Marca de las copias de conflicto: `<id original>-conflict-<hash>` con título «… (conflicto - equipo, fecha)». */
const CONFLICT_ID_RE = /^(.+)-conflict-[0-9a-f]+$/i;
const CONFLICT_TITLE_RE = /\s*\(conflicto - .+\)$/;
const CONFLICT_DEVICE_RE = /\(conflicto - (.+), [^,]+\)$/;
const dec = new TextDecoder();

export type ConflictReviewDeps = {
  workspaces: WorkspaceManager;
  clock: Clock;
  /** Nombre de este equipo, para etiquetar la versión local. */
  deviceName: () => string;
};

export const isConflictCopyId = (pageId: string): boolean => CONFLICT_ID_RE.test(pageId);
export const isConflictCopyTitle = (title: string): boolean => CONFLICT_TITLE_RE.test(title);
export const stripConflictTitleSuffix = (title: string): string => title.replace(CONFLICT_TITLE_RE, "").trim();

/** RF-109: un aviso sigue vigente solo mientras su copia exista, no esté en la papelera y conserve la marca de conflicto. */
export function isConflictStillPending(
  copy: { deletedAt?: unknown; trashedAt?: unknown; title?: unknown } | null | undefined,
): boolean {
  if (!copy) return false;
  if (copy.deletedAt != null || copy.trashedAt != null) return false;
  return typeof copy.title === "string" && isConflictCopyTitle(copy.title);
}

/**
 * RF-109: filtra los registros de conflicto dejando únicamente aquellos cuya copia sigue viva
 * (sin eliminar ni enviar a la papelera) en el mapa de archivos del respaldo/estado final.
 */
export function filterLiveConflicts(
  records: readonly ConflictRecord[],
  files: ReadonlyMap<string, Uint8Array>,
): ConflictRecord[] {
  const out: ConflictRecord[] = [];
  for (const rec of records) {
    // Conflicto de espacio completo (workspaceId === conflictPageId === originalPageId o sin página distinta)
    if (rec.originalPageId === rec.conflictPageId) {
      if (files.has(`workspaces/${rec.workspaceId}/workspace.json`)) out.push(rec);
      continue;
    }
    const pageBytes = files.get(`workspaces/${rec.workspaceId}/data/${rec.conflictPageId}.json`);
    if (!pageBytes) continue;
    try {
      const parsed = JSON.parse(dec.decode(pageBytes)) as { deletedAt?: unknown; trashedAt?: unknown; title?: unknown };
      if (parsed.deletedAt != null || parsed.trashedAt != null) continue;
      if (typeof parsed.title === "string" && !isConflictCopyTitle(parsed.title)) continue;
      out.push(rec);
    } catch {
      // Si el JSON no es legible, conservamos el aviso para que la persona lo revise.
      out.push(rec);
    }
  }
  return out;
}

type Flat = ConflictDiffBlockItem;

function flatten(blocks: readonly Block[], depth = 0, out: Flat[] = []): Flat[] {
  for (const b of blocks) {
    const text = Array.isArray(b.content) ? inlineToText(b.content) : "";
    out.push({ id: b.id, type: b.type, text, depth });
    if (b.children?.length) flatten(b.children, depth + 1, out);
  }
  return out;
}

function stripBlockIds(block: Block): Record<string, unknown> {
  return {
    type: block.type,
    props: block.props,
    content: block.content,
    children: (block.children ?? []).map(stripBlockIds),
  };
}

/**
 * Firma canónica del árbol de bloques (RF-110): incluye tipo, propiedades (diagramas, código,
 * imágenes, ecuaciones, estado de casillas…), contenido y jerarquía, ignorando únicamente el `id`.
 */
export function canonicalBlocksSignature(blocks: readonly Block[]): string {
  return stableJson(blocks.map(stripBlockIds));
}

/** Alinea por `id` de bloque: los del original primero y después los que solo existen en la copia. */
export function diffBlocks(local: readonly Flat[], remote: readonly Flat[]): ConflictDiffRow[] {
  const remoteById = new Map(remote.map((b) => [b.id, b] as const));
  const seen = new Set<string>();
  const rows: ConflictDiffRow[] = [];
  for (const l of local) {
    const r = remoteById.get(l.id) ?? null;
    if (r) seen.add(l.id);
    rows.push({
      status: !r ? "removed" : r.text === l.text && r.type === l.type ? "unchanged" : "changed",
      local: l,
      remote: r,
    });
  }
  for (const r of remote) if (!seen.has(r.id)) rows.push({ status: "added", local: null, remote: r });
  return rows;
}

async function loadBlocks(store: SqlStore, clock: Clock, pageId: string): Promise<Block[]> {
  const doc = await new DocStore(store, clock).loadIn(store, pageId);
  return fromYjs(doc.getXmlFragment("doc"));
}

async function openWs(deps: ConflictReviewDeps, workspaceId: string): Promise<Result<SqlStore>> {
  const opened = await deps.workspaces.open(workspaceId);
  return opened.ok ? ok(opened.value.store) : opened;
}

/** RF-107: datos de la pantalla lado a lado (original vs. copia de conflicto). */
export async function loadConflictComparison(
  deps: ConflictReviewDeps,
  record: ConflictRecord,
): Promise<Result<ConflictComparisonData>> {
  const store = await openWs(deps, record.workspaceId);
  if (!store.ok) return store;
  const pages = new PagesRepo(store.value, deps.clock);
  const original = await pages.get(record.originalPageId);
  const copy = await pages.get(record.conflictPageId);
  if (!original.ok) return original;
  if (!copy.ok) return copy;

  const localBlocks = await loadBlocks(store.value, deps.clock, original.value.id);
  const remoteBlocks = await loadBlocks(store.value, deps.clock, copy.value.id);
  const local = flatten(localBlocks);
  const remote = flatten(remoteBlocks);

  const metadataDiffs: string[] = [];
  const o: Page = original.value;
  const c: Page = copy.value;
  if (o.icon !== c.icon) metadataDiffs.push("icon");
  if (o.cover !== c.cover) metadataDiffs.push("cover");
  if (stableJson(o.style ?? {}) !== stableJson(c.style ?? {})) metadataDiffs.push("style");
  if (o.favorite !== c.favorite) metadataDiffs.push("favorite");

  const remoteTitle = stripConflictTitleSuffix(c.title);
  const sameBlocks = canonicalBlocksSignature(localBlocks) === canonicalBlocksSignature(remoteBlocks);

  return ok({
    conflictId: record.id,
    workspaceId: record.workspaceId,
    originalPageId: record.originalPageId,
    conflictPageId: record.conflictPageId,
    localTitle: o.title,
    remoteTitle,
    localDeviceName: deps.deviceName(),
    remoteDeviceName: record.sourceDeviceName,
    localUpdatedAt: o.updatedAt,
    remoteUpdatedAt: record.conflictAt,
    metadataDiffs,
    rows: diffBlocks(local, remote),
    sameContent: sameBlocks && o.title === remoteTitle && metadataDiffs.length === 0,
  });
}

/**
 * RF-103 / RF-107 / RF-109: resuelve una copia de conflicto.
 * - `keep_local`: guarda la versión de la copia en «Versiones» del original y manda la copia a la papelera.
 * - `keep_remote`: guarda el original en «Versiones», aplica contenido/título/metadatos de la copia y manda la copia a la papelera.
 * - `keep_both`: crea una página nueva normal con id nuevo junto a la original y manda la copia a la papelera.
 * El cambio viaja con la sincronización, así el aviso desaparece también en los demás equipos.
 */
export async function resolveConflict(
  deps: ConflictReviewDeps,
  record: ConflictRecord,
  choice: ConflictResolutionChoice,
): Promise<Result<void>> {
  const opened = await openWs(deps, record.workspaceId);
  if (!opened.ok) return opened;
  const store = opened.value;
  const pages = new PagesRepo(store, deps.clock);
  const svc = new PageService(store, deps.clock);
  const copy = await pages.get(record.conflictPageId);
  if (!copy.ok) return ok(undefined); // ya no existe: nada que resolver

  const cleanTitle = stripConflictTitleSuffix(copy.value.title);
  const docs = new DocStore(store, deps.clock);
  const history = new HistoryService(new SqliteSnapshotRepo(store, deps.clock), deps.clock);

  if (choice === "keep_local") {
    const original = await pages.get(record.originalPageId);
    if (original.ok) {
      const copyDoc = await docs.loadIn(store, copy.value.id);
      const saved = await history.recordConflictVersion(original.value.id, Y.encodeStateAsUpdate(copyDoc), {
        sourceDeviceName: record.sourceDeviceName,
        sourceKind: "conflict_resolution",
        createdAt: record.conflictAt,
      });
      if (!saved.ok) return err(saved.error);
    }
    const t = await pages.trash(copy.value.id);
    return t.ok ? ok(undefined) : t;
  }

  if (choice === "keep_both") {
    const original = await pages.get(record.originalPageId);
    const copyBlocks = await loadBlocks(store, deps.clock, copy.value.id);
    const newTitle =
      original.ok && cleanTitle === original.value.title
        ? `${cleanTitle} (${record.sourceDeviceName || "2"})`
        : cleanTitle;
    const created = await svc.createWithBlocks(
      {
        parentId: original.ok ? original.value.parentId : copy.value.parentId,
        title: newTitle,
        kind: copy.value.kind,
      },
      copyBlocks,
    );
    if (!created.ok) return created;
    if (copy.value.icon !== null) await pages.setIcon(created.value.id, copy.value.icon);
    await pages.setProps(created.value.id, {
      cover: copy.value.cover,
      coverCredit: copy.value.coverCredit,
      style: copy.value.style,
      description: copy.value.description,
    });
    const t = await pages.trash(copy.value.id);
    return t.ok ? ok(undefined) : t;
  }

  // keep_remote
  const original = await pages.get(record.originalPageId);
  if (!original.ok) return original;
  const current = await docs.loadIn(store, original.value.id);
  const saved = await history.recordConflictVersion(original.value.id, Y.encodeStateAsUpdate(current), {
    sourceDeviceName: deps.deviceName(),
    sourceKind: "conflict_resolution",
  });
  if (!saved.ok) return err(saved.error);

  const blocks = await loadBlocks(store, deps.clock, copy.value.id);
  const updates: Uint8Array[] = [];
  current.on("update", (u: Uint8Array) => updates.push(u));
  current.transact(() => {
    const frag = current.getXmlFragment("doc");
    frag.delete(0, frag.length);
    toYjs(blocks, frag);
  });
  for (const u of updates) {
    const r = await svc.saveUpdate(original.value.id, u);
    if (!r.ok) return r;
  }
  if (cleanTitle !== original.value.title) {
    const r = await svc.rename(original.value.id, cleanTitle);
    if (!r.ok) return r;
  }
  if (copy.value.icon !== original.value.icon) {
    const r = await pages.setIcon(original.value.id, copy.value.icon);
    if (!r.ok) return r;
  }
  if (copy.value.favorite !== original.value.favorite) {
    const r = await pages.setFavorite(original.value.id, copy.value.favorite);
    if (!r.ok) return r;
  }
  if (
    copy.value.cover !== original.value.cover ||
    stableJson(copy.value.style ?? {}) !== stableJson(original.value.style ?? {}) ||
    copy.value.description !== original.value.description
  ) {
    const r = await pages.setProps(original.value.id, {
      cover: copy.value.cover,
      coverCredit: copy.value.coverCredit,
      style: copy.value.style,
      description: copy.value.description,
    });
    if (!r.ok) return r;
  }

  const t = await pages.trash(copy.value.id);
  return t.ok ? ok(undefined) : t;
}

/**
 * RF-110: inspecciona un espacio y clasifica las copias «(conflicto - …)» vivas en idénticas a su original
 * (sin comparar metadatos ni título) y distintas (para llevarlas a la pantalla de revisión).
 */
export async function scanLegacyConflictCopies(
  deps: ConflictReviewDeps,
  workspaceId: string,
  nowMs: number,
): Promise<Result<{ identicalIds: string[]; toReview: ConflictRecord[] }>> {
  const opened = await openWs(deps, workspaceId);
  if (!opened.ok) return opened;
  const store = opened.value;
  const pages = new PagesRepo(store, deps.clock);
  const rows = await store.query<{ id: string; title: string; updated_at: number }>(
    "SELECT id, title, updated_at FROM pages WHERE deleted_at IS NULL AND title LIKE '%(conflicto - %'",
  );
  const identicalIds: string[] = [];
  const toReview: ConflictRecord[] = [];
  for (const row of rows) {
    if (!isConflictCopyTitle(row.title)) continue;
    const m = CONFLICT_ID_RE.exec(row.id);
    if (!m) continue;
    const original = await pages.get(m[1]!);
    if (!original.ok || original.value.deletedAt !== null) continue;
    const a = await loadBlocks(store, deps.clock, original.value.id);
    const b = await loadBlocks(store, deps.clock, row.id);
    if (canonicalBlocksSignature(a) === canonicalBlocksSignature(b)) {
      identicalIds.push(row.id);
    } else {
      toReview.push({
        id: row.id,
        workspaceId,
        originalPageId: original.value.id,
        conflictPageId: row.id,
        title: row.title,
        sourceDeviceName: CONFLICT_DEVICE_RE.exec(row.title)?.[1] ?? "",
        conflictAt: row.updated_at || nowMs,
      });
    }
  }
  return ok({ identicalIds, toReview });
}

/**
 * RF-110: manda a la papelera las copias «(conflicto - …)» cuyo contenido canónico es igual al de su original
 * (sin borrar ninguna de forma definitiva) y devuelve las distintas para llevarlas a revisión.
 */
export async function cleanupLegacyConflictCopies(
  deps: ConflictReviewDeps,
  workspaceId: string,
  nowMs: number,
): Promise<Result<{ trashed: number; toReview: ConflictRecord[] }>> {
  const scan = await scanLegacyConflictCopies(deps, workspaceId, nowMs);
  if (!scan.ok) return scan;
  if (scan.value.identicalIds.length === 0) return ok({ trashed: 0, toReview: scan.value.toReview });
  const opened = await openWs(deps, workspaceId);
  if (!opened.ok) return opened;
  const pages = new PagesRepo(opened.value, deps.clock);
  let trashed = 0;
  for (const id of scan.value.identicalIds) {
    const t = await pages.trash(id);
    if (!t.ok) return err(appError("STORAGE", "No se pudo mandar a la papelera una copia de conflicto", { pageId: id }));
    trashed += 1;
  }
  return ok({ trashed, toReview: scan.value.toReview });
}

export type LegacyConflictCleanupOnceResult = {
  skipped: boolean;
  trashed: number;
  toReview: ConflictRecord[];
  touchedWorkspaceIds: string[];
};

/**
 * RF-110: ejecuta la limpieza de copias de conflicto heredadas una sola vez por equipo.
 * Antes de mandar copias iguales a la papelera, crea un punto de seguridad local si se proporciona `rollbackStore`.
 */
export async function runLegacyConflictCleanupOnce(deps: ConflictReviewDeps & {
  syncState: SyncStateStore;
  rollbackStore?: RollbackStore;
  buildLocalSnapshot?: () => Promise<{ files: Map<string, Uint8Array> }>;
}): Promise<Result<LegacyConflictCleanupOnceResult>> {
  const state = await deps.syncState.load();
  if (state?.conflictCleanupDone) {
    return ok({ skipped: true, trashed: 0, toReview: [], touchedWorkspaceIds: [] });
  }
  const list = await deps.workspaces.list();
  if (!list.ok) return list;

  const nowMs = deps.clock.now();
  const identicalByWs = new Map<string, string[]>();
  const toReview: ConflictRecord[] = [];
  for (const ws of list.value) {
    const scan = await scanLegacyConflictCopies(deps, ws.id, nowMs);
    if (!scan.ok) continue;
    if (scan.value.identicalIds.length > 0) identicalByWs.set(ws.id, scan.value.identicalIds);
    toReview.push(...scan.value.toReview);
  }

  // Punto de seguridad local antes de tocar ninguna copia existente.
  if (identicalByWs.size > 0 && deps.rollbackStore && deps.buildLocalSnapshot) {
    const snap = await deps.buildLocalSnapshot();
    const rb = await createSafetyRollback({
      store: deps.rollbackStore,
      files: snap.files,
      reason: "legacy-conflict-cleanup",
      clock: deps.clock,
    });
    if (!rb.ok) return rb;
  }

  let trashed = 0;
  const touchedWorkspaceIds: string[] = [];
  for (const [wsId, ids] of identicalByWs) {
    const opened = await openWs(deps, wsId);
    if (!opened.ok) continue;
    const pages = new PagesRepo(opened.value, deps.clock);
    for (const id of ids) {
      const t = await pages.trash(id);
      if (!t.ok) return err(appError("STORAGE", "No se pudo mandar a la papelera una copia de conflicto", { pageId: id }));
      trashed += 1;
    }
    touchedWorkspaceIds.push(wsId);
  }

  // Releer el estado más reciente para no pisar escrituras concurrentes de una sincronización en curso.
  const latest = await deps.syncState.load();
  const merged = new Map<string, ConflictRecord>();
  for (const r of latest?.pendingConflicts ?? state?.pendingConflicts ?? []) merged.set(r.conflictPageId, r);
  for (const r of toReview) merged.set(r.conflictPageId, r);
  if (latest || toReview.length > 0 || trashed > 0) {
    await deps.syncState.save({
      deviceId: latest?.deviceId ?? state?.deviceId ?? "dev-local",
      deviceName: latest?.deviceName ?? state?.deviceName ?? deps.deviceName(),
      destinationFingerprint: latest?.destinationFingerprint ?? state?.destinationFingerprint ?? null,
      baseManifest: latest?.baseManifest ?? state?.baseManifest ?? null,
      tombstones: latest?.tombstones ?? state?.tombstones ?? [],
      pendingConflicts: [...merged.values()],
      lastSyncAt: latest?.lastSyncAt ?? state?.lastSyncAt ?? null,
      conflictCleanupDone: true,
    });
  }

  return ok({ skipped: false, trashed, toReview, touchedWorkspaceIds });
}
