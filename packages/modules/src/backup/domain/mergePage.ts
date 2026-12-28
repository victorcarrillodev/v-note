import { stableJson } from "@vnote/shared";
import type { Block } from "@vnote/modules/content";
import { compareStrings, isRecord, parseUpdatedAt } from "./syncMergeShared";

/** Representación serializada de una página (`data/<id>.json`). */
export type SerializedPage = {
  id: string;
  parentId: string | null;
  position: string;
  title: string;
  icon: string | null;
  cover: string | null;
  kind: string;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  deletedRootId: string | null;
  style?: Record<string, unknown>;
  description?: string;
  locked?: boolean;
  coverCredit?: Record<string, unknown>;
  pageDefaults?: unknown;
  width?: unknown;
  trashedAt?: number | null;
  dictionary?: string[];
  blocks: Block[];
  [key: string]: unknown;
};

export type PageMergeInput = {
  base?: SerializedPage;
  local: SerializedPage;
  remote: SerializedPage;
  localDeviceName: string;
  remoteDeviceName: string;
};

export type PageLoserSnapshot = {
  page: SerializedPage;
  deviceName: string;
  updatedAt: number;
};

export type PageMergeResult = {
  merged: SerializedPage;
  changedFromLocal: boolean;
  changedFromRemote: boolean;
  metadataOnly: boolean;
  loserSnapshot: PageLoserSnapshot | null;
};

export type BlockDiffStatus = "unchanged" | "changed" | "added" | "removed";

export type BlockDiffRow = {
  id: string;
  status: BlockDiffStatus;
  depth: number;
  localBlock: Block | null;
  remoteBlock: Block | null;
};

type MergeSide = {
  page: SerializedPage;
  deviceName: string;
  updatedAt: number;
  canonical: string;
};

type BlockNode = {
  block: Block;
  parentId: string | null;
  ownJson: string;
  childIds: string[];
};

type TreeIndex = {
  nodes: Map<string, BlockNode>;
  rootIds: string[];
};

const ABSENT = Symbol("ABSENT");
const START_ANCHOR = "";

function deepClone<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== "object") return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function ownPayloadJson(block: Block): string {
  return stableJson({
    type: block.type,
    props: block.props ?? {},
    ...(block.content !== undefined ? { content: block.content } : {}),
  });
}

function buildBlock(winner: Block, children: Block[]): Block {
  const out: Block = {
    id: winner.id,
    type: winner.type,
    props: deepClone(winner.props ?? {}),
    content: winner.content !== undefined ? deepClone(winner.content) : undefined,
    children,
  };
  if (winner.content === undefined) {
    delete (out as { content?: unknown }).content;
  }
  return out;
}

function normalizeBlocks(blocks: unknown): Block[] {
  return Array.isArray(blocks) ? (blocks as Block[]) : [];
}

function indexTree(blocks: readonly Block[]): TreeIndex {
  const nodes = new Map<string, BlockNode>();
  const rootIds: string[] = [];

  const visit = (list: readonly Block[], parentId: string | null): string[] => {
    const ids: string[] = [];
    for (const block of list) {
      if (!block || typeof block.id !== "string" || nodes.has(block.id)) continue;
      ids.push(block.id);
      const children = Array.isArray(block.children) ? block.children : [];
      const childIds = visit(children, block.id);
      nodes.set(block.id, {
        block,
        parentId,
        ownJson: ownPayloadJson(block),
        childIds,
      });
    }
    return ids;
  };

  rootIds.push(...visit(blocks, null));
  return { nodes, rootIds };
}

/**
 * Orden total estrictamente antisimétrico entre dos lados (`compareSides(A, B) === -compareSides(B, A)`).
 * Garantiza RF-111: `merge(base, A, B)` y `merge(base, B, A)` siempre eligen el mismo `primary` y `secondary`.
 */
function compareSides(a: MergeSide, b: MergeSide): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? 1 : -1;
  const byJson = compareStrings(a.canonical, b.canonical);
  if (byJson !== 0) return byJson;
  return compareStrings(a.deviceName, b.deviceName);
}

function propValue(obj: Record<string, unknown> | undefined, key: string): unknown {
  if (!obj || !Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === undefined) return ABSENT;
  return obj[key];
}

function valueJson(value: unknown): string {
  return value === ABSENT ? "__ABSENT__" : stableJson(value);
}

function mergeStringSet(
  baseList: readonly string[] | undefined,
  primaryList: readonly string[] | undefined,
  secondaryList: readonly string[] | undefined,
  hasBase: boolean,
): string[] {
  const pSet = new Set(primaryList ?? []);
  const sSet = new Set(secondaryList ?? []);
  if (!hasBase) {
    return [...new Set([...pSet, ...sSet])].sort(compareStrings);
  }
  const bSet = new Set(baseList ?? []);
  const out = new Set<string>();
  for (const w of new Set([...pSet, ...sSet])) {
    if ((pSet.has(w) && sSet.has(w)) || (pSet.has(w) && !bSet.has(w)) || (sSet.has(w) && !bSet.has(w))) {
      out.add(w);
    }
  }
  return [...out].sort(compareStrings);
}

function asStringArray(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter((x): x is string => typeof x === "string");
}

function mergeStyleObject(
  baseStyle: Record<string, unknown> | undefined,
  primaryStyle: Record<string, unknown> | undefined,
  secondaryStyle: Record<string, unknown> | undefined,
  hasBase: boolean,
): Record<string, unknown> | undefined {
  if (!primaryStyle && !secondaryStyle) return undefined;
  const keys = new Set<string>([
    ...Object.keys(baseStyle ?? {}),
    ...Object.keys(primaryStyle ?? {}),
    ...Object.keys(secondaryStyle ?? {}),
  ]);
  const out: Record<string, unknown> = {};

  for (const key of [...keys].sort(compareStrings)) {
    if (key === "spellIgnoredWords") {
      const mergedWords = mergeStringSet(
        asStringArray(baseStyle?.[key]),
        asStringArray(primaryStyle?.[key]),
        asStringArray(secondaryStyle?.[key]),
        hasBase,
      );
      if (mergedWords.length > 0) out[key] = mergedWords;
      continue;
    }

    const bVal = propValue(baseStyle, key);
    const pVal = propValue(primaryStyle, key);
    const sVal = propValue(secondaryStyle, key);

    if (isRecord(pVal) && isRecord(sVal)) {
      const sub = mergeStyleObject(
        isRecord(bVal) ? bVal : undefined,
        pVal,
        sVal,
        hasBase && isRecord(bVal),
      );
      if (sub && Object.keys(sub).length > 0) out[key] = sub;
      continue;
    }

    const chosen = pickThreeWayValue(bVal, pVal, sVal, hasBase);
    if (chosen !== ABSENT) out[key] = deepClone(chosen);
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function pickThreeWayValue(
  bVal: unknown,
  pVal: unknown,
  sVal: unknown,
  hasBase: boolean,
): unknown {
  const pJson = valueJson(pVal);
  const sJson = valueJson(sVal);
  if (pJson === sJson) return pVal;
  if (!hasBase) return pVal;
  const bJson = valueJson(bVal);
  const pChanged = pJson !== bJson;
  const sChanged = sJson !== bJson;
  if (pChanged && !sChanged) return pVal;
  if (!pChanged && sChanged) return sVal;
  return pVal;
}

function mergePageProperties(
  base: SerializedPage | undefined,
  primary: SerializedPage,
  secondary: SerializedPage,
  mergedBlocks: Block[],
): SerializedPage {
  const hasBase = base !== undefined;
  const out: Record<string, unknown> = {};
  const skip = new Set(["id", "blocks", "createdAt", "updatedAt", "style", "dictionary"]);

  out.id = primary.id ?? secondary.id;

  const createdCandidates = [primary.createdAt, secondary.createdAt].filter(
    (n): n is number => typeof n === "number" && Number.isFinite(n),
  );
  if (createdCandidates.length > 0) out.createdAt = Math.min(...createdCandidates);
  out.updatedAt = Math.max(parseUpdatedAt(primary.updatedAt), parseUpdatedAt(secondary.updatedAt));

  const keys = new Set<string>([
    ...Object.keys(base ?? {}),
    ...Object.keys(primary),
    ...Object.keys(secondary),
  ]);

  for (const key of [...keys].sort(compareStrings)) {
    if (skip.has(key)) continue;
    const chosen = pickThreeWayValue(propValue(base, key), propValue(primary, key), propValue(secondary, key), hasBase);
    if (chosen !== ABSENT) out[key] = deepClone(chosen);
  }

  const mergedStyle = mergeStyleObject(
    isRecord(base?.style) ? base.style : undefined,
    isRecord(primary.style) ? primary.style : undefined,
    isRecord(secondary.style) ? secondary.style : undefined,
    hasBase,
  );
  if (mergedStyle) out.style = mergedStyle;

  const hadDictionary =
    Array.isArray(base?.dictionary) || Array.isArray(primary.dictionary) || Array.isArray(secondary.dictionary);
  if (hadDictionary) {
    const mergedDict = mergeStringSet(
      asStringArray(base?.dictionary),
      asStringArray(primary.dictionary),
      asStringArray(secondary.dictionary),
      hasBase,
    );
    if (mergedDict.length > 0 || (Array.isArray(primary.dictionary) && Array.isArray(secondary.dictionary))) {
      out.dictionary = mergedDict;
    }
  }

  out.blocks = mergedBlocks;
  return out as SerializedPage;
}

/**
 * Comprueba si un bloque (presente en `side` y ausente en `other`) o alguno de sus descendientes
 * fue editado, añadido o movido dentro del subárbol respecto a `base` (RF-101).
 */
function subtreeWasEditedAgainstDelete(
  id: string,
  base: TreeIndex,
  side: TreeIndex,
  other: TreeIndex,
  memo: Map<string, boolean>,
): boolean {
  const cached = memo.get(id);
  if (cached !== undefined) return cached;

  const sNode = side.nodes.get(id);
  if (!sNode) {
    memo.set(id, false);
    return false;
  }
  const bNode = base.nodes.get(id);
  if (!bNode || sNode.ownJson !== bNode.ownJson || sNode.parentId !== bNode.parentId) {
    memo.set(id, true);
    return true;
  }

  for (const childId of sNode.childIds) {
    const childBase = base.nodes.get(childId);
    const childSide = side.nodes.get(childId);
    if (!childSide) continue;
    // Hijo nuevo o movido dentro de este subárbol -> el subárbol se editó
    if (!childBase || childBase.parentId !== childSide.parentId) {
      memo.set(id, true);
      return true;
    }
    // Hijo ausente en `other` cuyo propio subárbol se editó
    if (!other.nodes.has(childId) && subtreeWasEditedAgainstDelete(childId, base, side, other, memo)) {
      memo.set(id, true);
      return true;
    }
  }

  memo.set(id, false);
  return false;
}

/** Marca como vivos un bloque resucitado y todos sus descendientes ausentes en `other` (borrados en bloque con su padre). */
function resurrectSubtree(
  id: string,
  side: TreeIndex,
  other: TreeIndex,
  survivingPayload: Map<string, Block>,
): void {
  const sNode = side.nodes.get(id);
  if (!sNode) return;
  if (!survivingPayload.has(id)) survivingPayload.set(id, sNode.block);
  for (const childId of sNode.childIds) {
    if (!other.nodes.has(childId)) {
      resurrectSubtree(childId, side, other, survivingPayload);
    }
  }
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Inserta elementos de `baseOrder` ausentes en `ordered` en su posición relativa respecto a `baseOrder`. */
function restoreMissingInBaseOrder(ordered: readonly string[], baseOrder: readonly string[]): string[] {
  const present = new Set(ordered);
  const missing = baseOrder.filter((id) => !present.has(id));
  if (missing.length === 0) return [...ordered];

  const byAnchor = new Map<string, string[]>();
  let anchor = START_ANCHOR;
  for (const id of baseOrder) {
    if (present.has(id)) {
      anchor = id;
    } else {
      const bucket = byAnchor.get(anchor) ?? [];
      bucket.push(id);
      byAnchor.set(anchor, bucket);
    }
  }

  const result: string[] = [];
  const start = byAnchor.get(START_ANCHOR);
  if (start) result.push(...start);
  for (const id of ordered) {
    result.push(id);
    const after = byAnchor.get(id);
    if (after) result.push(...after);
  }
  return result;
}

function orderChildrenWithBase(
  parentId: string | null,
  childSet: ReadonlySet<string>,
  base: TreeIndex,
  primary: TreeIndex,
  secondary: TreeIndex,
): string[] {
  const baseRaw = parentId === null ? base.rootIds : (base.nodes.get(parentId)?.childIds ?? []);
  const primRaw = parentId === null ? primary.rootIds : (primary.nodes.get(parentId)?.childIds ?? []);
  const secRaw = parentId === null ? secondary.rootIds : (secondary.nodes.get(parentId)?.childIds ?? []);

  const B = baseRaw.filter((id) => childSet.has(id));
  const L1 = primRaw.filter((id) => childSet.has(id));
  const L2 = secRaw.filter((id) => childSet.has(id));

  const kSet = new Set(B);
  const l1Set = new Set(L1);
  const l2Set = new Set(L2);

  const L1K = L1.filter((id) => kSet.has(id));
  const L2K = L2.filter((id) => kSet.has(id));
  const B1 = B.filter((id) => l1Set.has(id));
  const B2 = B.filter((id) => l2Set.has(id));

  const pReordered = !arraysEqual(L1K, B1);
  const sReordered = !arraysEqual(L2K, B2);

  let backbone: string[];
  if (pReordered) {
    backbone = restoreMissingInBaseOrder(L1K, B);
  } else if (sReordered) {
    backbone = restoreMissingInBaseOrder(L2K, B);
  } else {
    backbone = [...B];
  }

  // Bloques entrantes (añadidos o movidos a este padre): anclados a su vecino izquierdo en K.
  const primBuckets = new Map<string, string[]>();
  const secBuckets = new Map<string, string[]>();
  const placedIncoming = new Set<string>();

  let anchor = START_ANCHOR;
  for (const id of L1) {
    if (kSet.has(id)) {
      anchor = id;
    } else if (!placedIncoming.has(id)) {
      placedIncoming.add(id);
      const bucket = primBuckets.get(anchor) ?? [];
      bucket.push(id);
      primBuckets.set(anchor, bucket);
    }
  }

  anchor = START_ANCHOR;
  for (const id of L2) {
    if (kSet.has(id)) {
      anchor = id;
    } else if (!placedIncoming.has(id)) {
      placedIncoming.add(id);
      const bucket = secBuckets.get(anchor) ?? [];
      bucket.push(id);
      secBuckets.set(anchor, bucket);
    }
  }

  // Fallback por si un bloque sobrevivió por reasignación de padre sin aparecer en L1 ni L2 de este padre
  const orphanIncoming = [...childSet].filter((id) => !kSet.has(id) && !placedIncoming.has(id)).sort(compareStrings);

  const emitGap = (gapKey: string, out: string[]) => {
    const pRun = primBuckets.get(gapKey);
    const sRun = secBuckets.get(gapKey);
    if (pRun && sRun) {
      // Orden determinista y conmutativo por id cuando ambos lados insertan en el mismo hueco
      if (compareStrings(pRun[0]!, sRun[0]!) <= 0) {
        out.push(...pRun, ...sRun);
      } else {
        out.push(...sRun, ...pRun);
      }
    } else if (pRun) {
      out.push(...pRun);
    } else if (sRun) {
      out.push(...sRun);
    }
  };

  const result: string[] = [];
  emitGap(START_ANCHOR, result);
  for (const id of backbone) {
    result.push(id);
    emitGap(id, result);
  }
  result.push(...orphanIncoming);
  return result;
}

function orderChildrenWithoutBase(
  parentId: string | null,
  childSet: ReadonlySet<string>,
  primary: TreeIndex,
  secondary: TreeIndex,
): string[] {
  const primRaw = parentId === null ? primary.rootIds : (primary.nodes.get(parentId)?.childIds ?? []);
  const secRaw = parentId === null ? secondary.rootIds : (secondary.nodes.get(parentId)?.childIds ?? []);

  const L1 = primRaw.filter((id) => childSet.has(id));
  const L2 = secRaw.filter((id) => childSet.has(id));
  const l1Set = new Set(L1);

  const hasSharedAnchor = L2.some((id) => l1Set.has(id));
  const secBuckets = new Map<string, string[]>();
  const trailing: string[] = [];

  if (!hasSharedAnchor) {
    for (const id of L2) {
      if (!l1Set.has(id)) trailing.push(id);
    }
  } else {
    let anchor = START_ANCHOR;
    for (const id of L2) {
      if (l1Set.has(id)) {
        anchor = id;
      } else {
        const bucket = secBuckets.get(anchor) ?? [];
        bucket.push(id);
        secBuckets.set(anchor, bucket);
      }
    }
  }

  const result: string[] = [];
  const start = secBuckets.get(START_ANCHOR);
  if (start) result.push(...start);
  for (const id of L1) {
    result.push(id);
    const after = secBuckets.get(id);
    if (after) result.push(...after);
  }
  result.push(...trailing);

  const seen = new Set(result);
  const rest = [...childSet].filter((id) => !seen.has(id)).sort(compareStrings);
  result.push(...rest);
  return result;
}

function mergeBlockTrees(
  baseBlocks: readonly Block[] | undefined,
  primaryBlocks: readonly Block[],
  secondaryBlocks: readonly Block[],
): { blocks: Block[]; hadBlockOverwrite: boolean } {
  const primary = indexTree(primaryBlocks);
  const secondary = indexTree(secondaryBlocks);
  const base = baseBlocks !== undefined ? indexTree(baseBlocks) : undefined;

  const survivingPayload = new Map<string, Block>();
  let hadBlockOverwrite = false;

  if (!base) {
    // Sin base (T-109): unión completa, nunca se pierde ningún bloque
    for (const [id, pNode] of primary.nodes) {
      const sNode = secondary.nodes.get(id);
      if (sNode && sNode.ownJson !== pNode.ownJson) {
        hadBlockOverwrite = true;
      }
      survivingPayload.set(id, pNode.block);
    }
    for (const [id, sNode] of secondary.nodes) {
      if (!survivingPayload.has(id)) {
        survivingPayload.set(id, sNode.block);
      }
    }
  } else {
    const allIds = new Set<string>([
      ...base.nodes.keys(),
      ...primary.nodes.keys(),
      ...secondary.nodes.keys(),
    ]);
    const pMemo = new Map<string, boolean>();
    const sMemo = new Map<string, boolean>();

    for (const id of allIds) {
      const bNode = base.nodes.get(id);
      const pNode = primary.nodes.get(id);
      const sNode = secondary.nodes.get(id);

      if (!bNode) {
        if (pNode && sNode) {
          if (pNode.ownJson !== sNode.ownJson) hadBlockOverwrite = true;
          survivingPayload.set(id, pNode.block);
        } else if (pNode) {
          survivingPayload.set(id, pNode.block);
        } else if (sNode) {
          survivingPayload.set(id, sNode.block);
        }
      } else if (pNode && sNode) {
        const pEdited = pNode.ownJson !== bNode.ownJson;
        const sEdited = sNode.ownJson !== bNode.ownJson;
        if (pEdited && !sEdited) {
          survivingPayload.set(id, pNode.block);
        } else if (!pEdited && sEdited) {
          survivingPayload.set(id, sNode.block);
        } else if (pEdited && sEdited) {
          if (pNode.ownJson !== sNode.ownJson) hadBlockOverwrite = true;
          survivingPayload.set(id, pNode.block);
        } else {
          survivingPayload.set(id, pNode.block);
        }
      } else if (pNode && !sNode) {
        if (subtreeWasEditedAgainstDelete(id, base, primary, secondary, pMemo)) {
          resurrectSubtree(id, primary, secondary, survivingPayload);
        }
      } else if (!pNode && sNode) {
        if (subtreeWasEditedAgainstDelete(id, base, secondary, primary, sMemo)) {
          resurrectSubtree(id, secondary, primary, survivingPayload);
        }
      }
    }
  }

  // Asignación de padre por bloque sobreviviente (respeta movimientos entre padres)
  const mergedParent = new Map<string, string | null>();
  for (const id of survivingPayload.keys()) {
    const bNode = base?.nodes.get(id);
    const pNode = primary.nodes.get(id);
    const sNode = secondary.nodes.get(id);

    let parentId: string | null;
    if (pNode && sNode) {
      if (bNode) {
        const pMoved = pNode.parentId !== bNode.parentId;
        const sMoved = sNode.parentId !== bNode.parentId;
        if (pMoved && !sMoved) parentId = pNode.parentId;
        else if (!pMoved && sMoved) parentId = sNode.parentId;
        else parentId = pNode.parentId;
      } else {
        parentId = pNode.parentId;
      }
    } else if (pNode) {
      parentId = pNode.parentId;
    } else {
      parentId = sNode!.parentId;
    }

    // Guardia de huérfanos: sube por ancestros hasta hallar un padre vivo o raíz
    const refTree = pNode && parentId === pNode.parentId ? primary : secondary;
    const seen = new Set<string>([id]);
    while (parentId !== null && !survivingPayload.has(parentId)) {
      if (seen.has(parentId)) {
        parentId = null;
        break;
      }
      seen.add(parentId);
      parentId = refTree.nodes.get(parentId)?.parentId ?? null;
    }

    mergedParent.set(id, parentId);
  }

  // Guardia de ciclos (p. ej. A movió X bajo Y y B movió Y bajo X): rompe deterministamente a favor de primary
  for (const id of [...survivingPayload.keys()].sort(compareStrings)) {
    const visited = new Set<string>();
    let curr: string | null = id;
    while (curr !== null) {
      if (visited.has(curr)) {
        // Rompe el ciclo en el nodo que introdujo el cambio de secondary (o en `curr` si no aplica)
        let breaker = curr;
        let probe: string | null = curr;
        const cycleNodes = new Set<string>();
        while (probe !== null && !cycleNodes.has(probe)) {
          cycleNodes.add(probe);
          const pNode = primary.nodes.get(probe);
          if (pNode && mergedParent.get(probe) !== pNode.parentId) {
            breaker = probe;
            break;
          }
          probe = mergedParent.get(probe) ?? null;
        }
        const fallback = primary.nodes.get(breaker)?.parentId ?? null;
        mergedParent.set(
          breaker,
          fallback !== null && survivingPayload.has(fallback) && !cycleNodes.has(fallback) ? fallback : null,
        );
        break;
      }
      visited.add(curr);
      curr = mergedParent.get(curr) ?? null;
    }
  }

  // Agrupar hijos por padre
  const childrenByParent = new Map<string | null, Set<string>>();
  for (const [id, parentId] of mergedParent) {
    const set = childrenByParent.get(parentId) ?? new Set<string>();
    set.add(id);
    childrenByParent.set(parentId, set);
  }

  const buildLevel = (parentId: string | null): Block[] => {
    const childSet = childrenByParent.get(parentId);
    if (!childSet || childSet.size === 0) return [];
    const orderedIds = base
      ? orderChildrenWithBase(parentId, childSet, base, primary, secondary)
      : orderChildrenWithoutBase(parentId, childSet, primary, secondary);
    return orderedIds.map((id) => buildBlock(survivingPayload.get(id)!, buildLevel(id)));
  };

  return { blocks: buildLevel(null), hadBlockOverwrite };
}

/**
 * Fusión pura a tres vías (y sin base) de una página serializada (`data/<id>.json`).
 * 100 % determinista y conmutativa: `merge(base, A, B)` y `merge(base, B, A)` producen
 * exactamente la misma página combinada, el mismo orden y el mismo `loserSnapshot` (RF-111).
 */
export function mergeSerializedPage(input: PageMergeInput): PageMergeResult {
  const localSide: MergeSide = {
    page: input.local,
    deviceName: input.localDeviceName,
    updatedAt: parseUpdatedAt(input.local.updatedAt),
    canonical: stableJson(input.local),
  };
  const remoteSide: MergeSide = {
    page: input.remote,
    deviceName: input.remoteDeviceName,
    updatedAt: parseUpdatedAt(input.remote.updatedAt),
    canonical: stableJson(input.remote),
  };

  const localBlocks = normalizeBlocks(input.local.blocks);
  const remoteBlocks = normalizeBlocks(input.remote.blocks);
  const sameBlocks = stableJson(localBlocks) === stableJson(remoteBlocks);

  const cmp = compareSides(localSide, remoteSide);
  const primary = cmp >= 0 ? localSide : remoteSide;
  const secondary = cmp >= 0 ? remoteSide : localSide;

  let mergedBlocks: Block[];
  let hadBlockOverwrite = false;

  if (sameBlocks) {
    mergedBlocks = deepClone(normalizeBlocks(primary.page.blocks));
  } else {
    const baseBlocks = input.base !== undefined ? normalizeBlocks(input.base.blocks) : undefined;
    const res = mergeBlockTrees(
      baseBlocks,
      normalizeBlocks(primary.page.blocks),
      normalizeBlocks(secondary.page.blocks),
    );
    mergedBlocks = res.blocks;
    hadBlockOverwrite = res.hadBlockOverwrite;
  }

  const merged = mergePageProperties(input.base, primary.page, secondary.page, mergedBlocks);
  const mergedCanonical = stableJson(merged);

  return {
    merged,
    changedFromLocal: mergedCanonical !== localSide.canonical,
    changedFromRemote: mergedCanonical !== remoteSide.canonical,
    metadataOnly: sameBlocks,
    loserSnapshot: hadBlockOverwrite
      ? {
          page: deepClone(secondary.page),
          deviceName: secondary.deviceName,
          updatedAt: secondary.updatedAt,
        }
      : null,
  };
}

type FlatBlock = {
  id: string;
  depth: number;
  block: Block;
  ownJson: string;
};

function flattenBlocks(blocks: readonly Block[], depth = 0, out: FlatBlock[] = []): FlatBlock[] {
  for (const block of blocks) {
    if (!block || typeof block.id !== "string") continue;
    out.push({ id: block.id, depth, block, ownJson: ownPayloadJson(block) });
    if (Array.isArray(block.children) && block.children.length > 0) {
      flattenBlocks(block.children, depth + 1, out);
    }
  }
  return out;
}

/**
 * Empareja bloques de dos versiones de página en orden de lectura para la vista de comparación
 * lado a lado (RF-107).
 */
export function comparePageBlocks(
  localBlocks: readonly Block[],
  remoteBlocks: readonly Block[],
): BlockDiffRow[] {
  const localFlat = flattenBlocks(localBlocks);
  const remoteFlat = flattenBlocks(remoteBlocks);

  const localById = new Map<string, FlatBlock>();
  for (const item of localFlat) if (!localById.has(item.id)) localById.set(item.id, item);

  const remoteById = new Map<string, FlatBlock>();
  for (const item of remoteFlat) if (!remoteById.has(item.id)) remoteById.set(item.id, item);

  // Anclar bloques exclusivos de remoto a su vecino izquierdo compartido más cercano
  const addedBuckets = new Map<string, FlatBlock[]>();
  const trailingAdded: FlatBlock[] = [];
  const hasShared = remoteFlat.some((item) => localById.has(item.id));

  if (!hasShared) {
    trailingAdded.push(...remoteFlat);
  } else {
    let anchor = START_ANCHOR;
    for (const item of remoteFlat) {
      if (localById.has(item.id)) {
        anchor = item.id;
      } else {
        const bucket = addedBuckets.get(anchor) ?? [];
        bucket.push(item);
        addedBuckets.set(anchor, bucket);
      }
    }
  }

  const rows: BlockDiffRow[] = [];
  const pushAdded = (items: FlatBlock[] | undefined) => {
    if (!items) return;
    for (const item of items) {
      rows.push({
        id: item.id,
        status: "added",
        depth: item.depth,
        localBlock: null,
        remoteBlock: item.block,
      });
    }
  };

  pushAdded(addedBuckets.get(START_ANCHOR));

  for (const lItem of localFlat) {
    const rItem = remoteById.get(lItem.id);
    if (!rItem) {
      rows.push({
        id: lItem.id,
        status: "removed",
        depth: lItem.depth,
        localBlock: lItem.block,
        remoteBlock: null,
      });
    } else {
      const same = lItem.ownJson === rItem.ownJson && lItem.depth === rItem.depth;
      rows.push({
        id: lItem.id,
        status: same ? "unchanged" : "changed",
        depth: lItem.depth,
        localBlock: lItem.block,
        remoteBlock: rItem.block,
      });
      pushAdded(addedBuckets.get(lItem.id));
    }
  }

  pushAdded(trailingAdded);
  return rows;
}

function stripBlockIds(block: Block): Record<string, unknown> {
  const children = Array.isArray(block.children) ? block.children.map(stripBlockIds) : [];
  return {
    type: block.type,
    props: block.props ?? {},
    ...(block.content !== undefined ? { content: block.content } : {}),
    children,
  };
}

/**
 * Comprueba si dos páginas tienen exactamente el mismo contenido de bloques, ignorando
 * metadatos (`updatedAt`, `position`, `favorite`, etc.), el título y los `id` de bloque (RF-110).
 */
export function pagesHaveSameContent(a: SerializedPage, b: SerializedPage): boolean {
  const aNorm = normalizeBlocks(a.blocks).map(stripBlockIds);
  const bNorm = normalizeBlocks(b.blocks).map(stripBlockIds);
  return stableJson(aNorm) === stableJson(bNorm);
}
