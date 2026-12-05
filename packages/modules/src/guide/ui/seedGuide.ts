import { type Clock, type Result } from "@vnote/shared";
import { type AssetStore } from "@vnote/modules/content";
import { type Workspace, type WorkspaceManager } from "@vnote/modules/workspaces";
import { commitImport } from "@vnote/modules/import";
import { buildGuidePlan, type GuideLang, type GuideShots } from "./guidePlan";

/** Sin almacén de adjuntos (p. ej. en pruebas): la guía se crea sin capturas. */
const noAssets: AssetStore = {
  put: () => Promise.reject(new Error("Sin almacén de adjuntos")),
  get: () => Promise.resolve(null),
  has: () => Promise.resolve(false),
  delete: () => Promise.resolve(),
  list: () => Promise.resolve([]),
};

/**
 * Crea el espacio de bienvenida con la guía de la app (todas las funciones y componentes, con capturas).
 * Si la creación falla a medias, no deja nada: la importación es atómica. Un fallo nunca estorba al primer arranque.
 */
export async function seedGuideWorkspace(a: {
  workspaces: WorkspaceManager; clock: Clock; lang: GuideLang; name: string;
  /** Almacén de adjuntos del espacio (por su ubicación); sin él la guía queda sin capturas. */
  assetsFor?: (location: string) => AssetStore;
  /** Capturas empaquetadas con la app. */
  loadShots?: () => Promise<GuideShots>;
}): Promise<Result<Workspace>> {
  const created = await a.workspaces.create({ name: a.name });
  if (!created.ok) return created;
  const discard = async () => { await a.workspaces.delete(created.value.id, { typedName: a.name }).catch(() => {}); };
  const opened = await a.workspaces.open(created.value.id);
  if (!opened.ok) { await discard(); return opened; }
  const assets = a.assetsFor ? a.assetsFor(created.value.location) : noAssets;
  const shots = a.assetsFor && a.loadShots ? await a.loadShots().catch(() => ({})) : {};
  const done = await commitImport(buildGuidePlan(a.lang, shots), { store: opened.value.store, assets, clock: a.clock, parentId: null });
  if (!done.ok) { await discard(); return done; }
  return { ok: true, value: created.value };
}
