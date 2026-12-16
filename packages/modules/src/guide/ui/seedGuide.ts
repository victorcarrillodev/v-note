import { type Clock, type Result } from "@vnote/shared";
import { type AssetStore } from "@vnote/modules/content";
import { type Workspace, type WorkspaceManager } from "@vnote/modules/workspaces";
import { commitImport } from "@vnote/modules/import";
import { buildGuidePlan, type GuideLang, type GuideShots } from "./guidePlan";
import { buildQuickIntroPage } from "./quickIntroPage";

/** Sin almacén de adjuntos (p. ej. en pruebas): la guía se crea sin capturas. */
const noAssets: AssetStore = {
  put: () => Promise.reject(new Error("Sin almacén de adjuntos")),
  get: () => Promise.resolve(null),
  has: () => Promise.resolve(false),
  delete: () => Promise.resolve(),
  list: () => Promise.resolve([]),
};

export type SeededGuide = Workspace & {
  quickIntroPageId: string;
  detailedGuidePageId: string;
};

/**
 * Crea el Espacio de Bienvenida con 2 páginas raíz:
 * 1) «Introducción rápida» (abierta al inicio) y 2) «Guía completa a detalle» (con las 22 subpáginas).
 */
export async function seedGuideWorkspace(a: {
  workspaces: WorkspaceManager;
  clock: Clock;
  lang: GuideLang;
  name: string;
  assetsFor?: (location: string) => AssetStore;
  loadShots?: () => Promise<GuideShots>;
}): Promise<Result<SeededGuide>> {
  const created = await a.workspaces.create({ name: a.name });
  if (!created.ok) return created;
  const discard = async () => { await a.workspaces.delete(created.value.id, { typedName: a.name }).catch(() => {}); };
  const opened = await a.workspaces.open(created.value.id);
  if (!opened.ok) { await discard(); return opened; }

  const assets = a.assetsFor ? a.assetsFor(created.value.location) : noAssets;
  const shots = a.assetsFor && a.loadShots ? await a.loadShots().catch(() => ({})) : {};
  const detailedPlan = buildGuidePlan(a.lang, shots);
  const quickIntro = buildQuickIntroPage(a.lang, { id: detailedPlan.root.id, title: detailedPlan.root.title });

  const introDone = await commitImport(
    { root: quickIntro, pageCount: 1, assets: new Map(), report: { source: "markdown", imported: [], approximated: [], omitted: [], brokenLinks: [] } },
    { store: opened.value.store, assets, clock: a.clock, parentId: null },
  );
  if (!introDone.ok) { await discard(); return introDone; }

  const detailedDone = await commitImport(detailedPlan, { store: opened.value.store, assets, clock: a.clock, parentId: null });
  if (!detailedDone.ok) { await discard(); return detailedDone; }

  return {
    ok: true,
    value: {
      ...created.value,
      quickIntroPageId: quickIntro.id,
      detailedGuidePageId: detailedPlan.root.id,
    },
  };
}
