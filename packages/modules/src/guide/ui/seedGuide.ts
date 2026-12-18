import { newId, type Clock, type Result } from "@vnote/shared";
import { type AssetStore, type Block } from "@vnote/modules/content";
import { type Workspace, type WorkspaceManager } from "@vnote/modules/workspaces";
import { commitImport, type PlanPage } from "@vnote/modules/import";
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

/**
 * Siembra 2 páginas de ejemplo útiles dentro del espacio personal «Mis apuntes»
 * para que la persona no enfrente una hoja en blanco (fáciles de editar o borrar).
 */
export async function seedPersonalStarterPages(a: {
  workspaces: WorkspaceManager;
  clock: Clock;
  workspaceId: string;
  location: string;
  lang: GuideLang;
  assetsFor?: (location: string) => AssetStore;
}): Promise<void> {
  const opened = await a.workspaces.open(a.workspaceId);
  if (!opened.ok) return;
  const assets = a.assetsFor ? a.assetsFor(a.location) : noAssets;
  const base = { textColor: "default", textAlignment: "left", backgroundColor: "default" };
  const l = (es: string, en: string) => (a.lang === "en" ? en : es);
  const mk = (type: string, props: Record<string, unknown>, textStr: string): Block => ({
    id: newId(),
    type,
    props,
    content: [{ type: "text", text: textStr, styles: {} }],
    children: [],
  });

  const pages: PlanPage[] = [
    {
      id: newId(),
      title: l("Apuntes de ejemplo", "Sample notes"),
      blocks: [
        mk("heading", { level: 1, isToggleable: false, ...base }, l("Apuntes de ejemplo", "Sample notes")),
        mk("paragraph", { ...base }, l(
          "Esta es tu primera nota en «Mis apuntes». Puedes editarla, agregar bloques escribiendo / o borrarla cuando quieras.",
          "This is your first note in “My notes”. Feel free to edit it, add blocks by typing /, or delete it anytime.",
        )),
        mk("callout", { variant: "info" }, l(
          "Tip: usa títulos, listas de verificación o diagramas para estudiar más claro.",
          "Tip: use headings, checklists, or diagrams to keep your study notes clear.",
        )),
      ],
      children: [],
    },
    {
      id: newId(),
      title: l("Lista de pendientes", "To-do list"),
      blocks: [
        mk("heading", { level: 1, isToggleable: false, ...base }, l("Lista de pendientes", "To-do list")),
        mk("checkListItem", { checked: false, ...base }, l("Probar escribir / para agregar un bloque nuevo", "Try typing / to add a new block")),
        mk("checkListItem", { checked: false, ...base }, l("Personalizar el ícono o portada de esta página", "Customize this page icon or cover")),
        mk("checkListItem", { checked: false, ...base }, l("Explorar la Guía de la app si quieres ver más funciones", "Explore the App Guide whenever you want to discover more tools")),
      ],
      children: [],
    },
  ];

  for (const root of pages) {
    await commitImport(
      { root, pageCount: 1, assets: new Map(), report: { source: "markdown", imported: [], approximated: [], omitted: [], brokenLinks: [] } },
      { store: opened.value.store, assets, clock: a.clock, parentId: null },
    ).catch(() => {});
  }
}
